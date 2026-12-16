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

/*
 * Acciones del dueño de una encuesta (B01). Escriben con el cliente del
 * usuario, así que RLS decide qué se puede cambiar.
 */

/** Mismo formulario que una asignación: nombre y planilla. */
export type EstadoEncuesta = EstadoAsignacion;

const ERROR_GENERAL = "No pudimos guardar los cambios. Inténtalo de nuevo.";

export async function crearEncuesta(
  _anterior: EstadoEncuesta,
  formulario: FormData,
): Promise<EstadoEncuesta> {
  const usuario = await obtenerUsuario();
  const nombre = normalizarNombre(formulario.get("nombre"));
  const planilla = formulario.get("planilla");
  const valores = {
    nombre,
    planilla: esUuid(planilla) ? planilla : "",
  };
  const errores: EstadoEncuesta["errores"] = {};
  const eNombre = errorNombre(nombre);
  if (eNombre) errores.nombre = eNombre;
  if (!esUuid(planilla)) errores.planilla = "Elige una planilla.";
  if (Object.keys(errores).length > 0) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("encuesta")
    .insert({ id_usuario: usuario.id, id_planilla: planilla, nombre })
    .select("id_encuesta")
    .single();
  if (error) return { valores, mensaje: ERROR_GENERAL };

  revalidatePath("/encuestas");
  redirect(`/encuestas/${data.id_encuesta}`);
}

/** Solo cambia el nombre: la planilla queda fija al crear la encuesta. */
export async function editarEncuesta(
  _anterior: EstadoEncuesta,
  formulario: FormData,
): Promise<EstadoEncuesta> {
  await obtenerUsuario();
  const id = formulario.get("id");
  const nombre = normalizarNombre(formulario.get("nombre"));
  const planilla = formulario.get("planilla");
  const valores = { nombre, planilla: esUuid(planilla) ? planilla : "" };
  if (!esUuid(id)) return { valores, mensaje: ERROR_GENERAL };
  const eNombre = errorNombre(nombre);
  if (eNombre) return { valores, errores: { nombre: eNombre } };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("encuesta")
    .update({ nombre })
    .eq("id_encuesta", id)
    .select("id_encuesta");
  if (error) return { valores, mensaje: ERROR_GENERAL };
  if (data.length === 0)
    return { valores, mensaje: "Solo el dueño puede editar la encuesta." };

  revalidatePath("/encuestas");
  redirect(`/encuestas/${id}`);
}

export async function eliminarEncuesta(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("id");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("encuesta")
    .delete()
    .eq("id_encuesta", id);
  if (error) throw new Error("No se pudo eliminar la encuesta");

  revalidatePath("/encuestas");
  redirect("/encuestas");
}

/** Abre o cierra la encuesta. Cerrada, los alumnos no pueden responder. */
export async function cambiarEstadoEncuesta(
  formulario: FormData,
): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("id");
  const abierta = formulario.get("abierta") === "true";
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("encuesta")
    .update({ abierta })
    .eq("id_encuesta", id);
  if (error) throw new Error("No se pudo cambiar el estado de la encuesta");

  revalidatePath("/encuestas");
  refresh();
}

export type ResultadoBloqueo = { ok: true } | { ok: false; error: string };

/**
 * Bloquea o desbloquea bloques de la encuesta (B02). Los votos que había en
 * ellos no se tocan: solo dejan de contar mientras estén bloqueados.
 */
export async function bloquearBloques(
  idEncuesta: string,
  bloques: string[],
  bloquear: boolean,
): Promise<ResultadoBloqueo> {
  await obtenerUsuario();
  if (
    !esUuid(idEncuesta) ||
    bloques.length === 0 ||
    bloques.length > 200 ||
    !bloques.every(esUuid)
  )
    return { ok: false, error: "Cambio no válido." };

  const supabase = await crearClienteServidor();
  const { error } = bloquear
    ? await supabase.from("encuesta_bloqueo").upsert(
        bloques.map((id_bloque) => ({ id_encuesta: idEncuesta, id_bloque })),
        { ignoreDuplicates: true },
      )
    : await supabase
        .from("encuesta_bloqueo")
        .delete()
        .eq("id_encuesta", idEncuesta)
        .in("id_bloque", bloques);
  if (error)
    return {
      ok: false,
      error: "No se pudo guardar el último cambio. Inténtalo de nuevo.",
    };
  return { ok: true };
}

/** El dueño borra la respuesta de un alumno. */
export async function borrarRespuesta(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("respuesta");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("respuesta")
    .delete()
    .eq("id_respuesta", id);
  if (error) throw new Error("No se pudo borrar la respuesta");

  revalidatePath("/encuestas");
  refresh();
}
