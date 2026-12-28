"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoAsignacion } from "@/lib/asignaciones/acciones";
import {
  errorNombre,
  esUuid,
  normalizarNombre,
} from "@/lib/asignaciones/validacion";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";
import { usoBloques } from "./datos";
import {
  cambiaHorario,
  describirUso,
  leerBloque,
  SIN_USO,
  valoresBloque,
  type ErroresBloque,
  type ValoresBloque,
} from "./validacion";

/*
 * Acciones sobre planillas propias (B05). Escriben con el cliente del
 * usuario: RLS solo deja cambiar planillas y bloques propios, y los triggers
 * de la base de datos impiden topes y cambios en bloques con horarios.
 * Ninguna acción cambia horarios ni disponibilidad que use el algoritmo, así
 * que no hace falta recalcular asignaciones.
 */

const ERROR_GENERAL = "No pudimos guardar los cambios. Inténtalo de nuevo.";
const ERROR_TOPE = "Se topa con otro bloque del mismo día.";
const ERROR_CON_HORARIOS =
  "Este bloque tiene horarios: solo puedes cambiar su etiqueta.";

/** Mismo formulario que una asignación: nombre y planilla de origen. */
export async function copiarPlanilla(
  _anterior: EstadoAsignacion,
  formulario: FormData,
): Promise<EstadoAsignacion> {
  await obtenerUsuario();
  const nombre = normalizarNombre(formulario.get("nombre"));
  const origen = formulario.get("planilla");
  const valores = { nombre, planilla: esUuid(origen) ? origen : "" };
  const errores: EstadoAsignacion["errores"] = {};
  const eNombre = errorNombre(nombre);
  if (eNombre) errores.nombre = eNombre;
  if (!esUuid(origen))
    errores.planilla = "Elige la planilla que quieres copiar.";
  if (Object.keys(errores).length > 0) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("copiar_planilla", {
    p_planilla: origen,
    p_nombre: nombre,
  });
  if (error || typeof data !== "string")
    return { valores, mensaje: ERROR_GENERAL };

  revalidatePath("/planillas");
  redirect(`/planillas/${data}`);
}

export interface EstadoNombrePlanilla {
  ok?: boolean;
  nombre?: string;
  error?: string;
}

export async function renombrarPlanilla(
  _anterior: EstadoNombrePlanilla,
  formulario: FormData,
): Promise<EstadoNombrePlanilla> {
  await obtenerUsuario();
  const id = formulario.get("id");
  const nombre = normalizarNombre(formulario.get("nombre"));
  const eNombre = errorNombre(nombre);
  if (eNombre) return { nombre, error: eNombre };
  if (!esUuid(id)) return { nombre, error: ERROR_GENERAL };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("planilla")
    .update({ nombre })
    .eq("id_planilla", id)
    .select("id_planilla");
  if (error || data.length === 0) return { nombre, error: ERROR_GENERAL };

  revalidatePath("/planillas");
  refresh();
  return { ok: true, nombre };
}

/** Borra una planilla propia que ninguna asignación ni encuesta usa. */
export async function eliminarPlanilla(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("id");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("planilla")
    .delete()
    .eq("id_planilla", id);
  // La página solo ofrece borrar planillas sin uso; si alguien empezó a
  // usarla entremedio, el trigger lo impide y la página se actualiza.
  if (error && !error.message.includes("está en uso"))
    throw new Error("No se pudo eliminar la planilla");

  revalidatePath("/planillas");
  if (error) refresh();
  else redirect("/planillas");
}

export interface EstadoBloque {
  ok?: boolean;
  valores?: ValoresBloque;
  errores?: ErroresBloque;
  mensaje?: string;
  /**
   * El cambio afecta marcas o votos ("3 marcas de disponibilidad"): se pide
   * confirmar y volver a enviar con `confirmado`.
   */
  confirmar?: string;
}

/** Lee la planilla y el bloque (si se edita) del formulario. */
function ids(formulario: FormData) {
  const planilla = formulario.get("planilla");
  const bloque = formulario.get("bloque");
  return {
    planilla: esUuid(planilla) ? planilla : null,
    bloque: esUuid(bloque) ? bloque : null,
  };
}

function mensajeError(
  mensaje: string,
): Pick<EstadoBloque, "errores" | "mensaje"> {
  if (mensaje.includes("se topa"))
    return { errores: { horaInicio: ERROR_TOPE } };
  if (mensaje.includes("tiene horarios"))
    return { mensaje: ERROR_CON_HORARIOS };
  return { mensaje: ERROR_GENERAL };
}

/**
 * Crea un bloque o edita uno existente. Si el bloque tiene horarios, solo
 * cambia su etiqueta. Si cambian el día o las horas de un bloque con marcas o
 * votos, primero pide confirmación.
 */
export async function guardarBloque(
  _anterior: EstadoBloque,
  formulario: FormData,
): Promise<EstadoBloque> {
  await obtenerUsuario();
  const valores = valoresBloque(formulario);
  const { planilla, bloque } = ids(formulario);
  if (!planilla) return { valores, mensaje: ERROR_GENERAL };
  const { datos, errores } = leerBloque(formulario);
  if (Object.keys(errores).length > 0) return { valores, errores };

  const supabase = await crearClienteServidor();
  const fila = {
    dia: datos.dia,
    hora_inicio: datos.horaInicio,
    hora_termino: datos.horaTermino,
    etiqueta: datos.etiqueta,
  };

  if (!bloque) {
    const { error } = await supabase
      .from("bloque")
      .insert({ id_planilla: planilla, ...fila });
    if (error) return { valores, ...mensajeError(error.message) };
  } else {
    const { data: actual } = await supabase
      .from("bloque")
      .select("id_bloque, dia, hora_inicio, hora_termino")
      .eq("id_bloque", bloque)
      .eq("id_planilla", planilla)
      .maybeSingle();
    if (!actual) return { valores, mensaje: ERROR_GENERAL };

    const cambia = cambiaHorario(
      {
        id: actual.id_bloque as string,
        dia: actual.dia as number,
        horaInicio: actual.hora_inicio as string,
        horaTermino: actual.hora_termino as string,
      },
      datos,
    );
    if (cambia) {
      const uso = (await usoBloques(planilla))[bloque] ?? SIN_USO;
      if (uso.horarios > 0) return { valores, mensaje: ERROR_CON_HORARIOS };
      const afectado = describirUso(uso);
      if (afectado && formulario.get("confirmado") !== "1")
        return { valores, confirmar: afectado };
    }

    const { data, error } = await supabase
      .from("bloque")
      .update(fila)
      .eq("id_bloque", bloque)
      .select("id_bloque");
    if (error) return { valores, ...mensajeError(error.message) };
    if (data.length === 0) return { valores, mensaje: ERROR_GENERAL };
  }

  revalidatePath("/planillas");
  refresh();
  return { ok: true };
}

/**
 * Borra un bloque sin horarios, junto con sus marcas de disponibilidad y
 * votos. La página pide confirmación indicando cuántos se pierden y no
 * ofrece borrar bloques con horarios; si alguien creó uno entremedio, el
 * trigger lo impide y la página se actualiza.
 */
export async function eliminarBloque(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const { planilla, bloque } = ids(formulario);
  if (!planilla || !bloque) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("bloque")
    .delete()
    .eq("id_bloque", bloque)
    .eq("id_planilla", planilla);
  if (error && !error.message.includes("tiene horarios"))
    throw new Error("No se pudo eliminar el bloque");

  revalidatePath("/planillas");
  refresh();
}
