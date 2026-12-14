"use server";

import { refresh } from "next/cache";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";
import { leerHorario, type ErroresHorario } from "./validacion";

/*
 * Solo el encargado puede crear, editar o borrar horarios: lo exige RLS.
 * El trigger horario_bloque_valido revisa que el bloque sea de la planilla
 * de la asignación. Después de cada cambio se recalcula la asignación en
 * línea (T21).
 */

export interface EstadoHorario {
  ok?: boolean;
  valores?: { etiqueta?: string; cantAyudantes?: string };
  errores?: ErroresHorario;
  mensaje?: string;
}

const ERROR_GENERAL = "No pudimos guardar el horario. Inténtalo de nuevo.";

function valores(formulario: FormData) {
  return {
    etiqueta: String(formulario.get("etiqueta") ?? ""),
    cantAyudantes: String(formulario.get("cantAyudantes") ?? ""),
  };
}

export async function crearHorario(
  _anterior: EstadoHorario,
  formulario: FormData,
): Promise<EstadoHorario> {
  await obtenerUsuario();
  const idAsignacion = formulario.get("asignacion");
  const idBloque = formulario.get("bloque");
  const { datos, errores } = leerHorario(formulario);
  if (!esUuid(idAsignacion) || !esUuid(idBloque))
    return { valores: valores(formulario), mensaje: ERROR_GENERAL };
  if (Object.keys(errores).length > 0)
    return { valores: valores(formulario), errores };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("horario").insert({
    id_asignacion: idAsignacion,
    id_bloque: idBloque,
    etiqueta: datos.etiqueta,
    cant_ayudantes: datos.cantAyudantes,
  });
  if (error) return { valores: valores(formulario), mensaje: ERROR_GENERAL };

  await recalcularEnLinea(idAsignacion);
  refresh();
  return { ok: true };
}

export async function editarHorario(
  _anterior: EstadoHorario,
  formulario: FormData,
): Promise<EstadoHorario> {
  await obtenerUsuario();
  const id = formulario.get("horario");
  const { datos, errores } = leerHorario(formulario);
  if (!esUuid(id))
    return { valores: valores(formulario), mensaje: ERROR_GENERAL };
  if (Object.keys(errores).length > 0)
    return { valores: valores(formulario), errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("horario")
    .update({ etiqueta: datos.etiqueta, cant_ayudantes: datos.cantAyudantes })
    .eq("id_horario", id)
    .select("id_asignacion");
  if (error || data.length === 0)
    return { valores: valores(formulario), mensaje: ERROR_GENERAL };

  await recalcularEnLinea(data[0].id_asignacion as string);
  refresh();
  return { ok: true };
}

export async function eliminarHorario(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("horario");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("horario")
    .delete()
    .eq("id_horario", id)
    .select("id_asignacion");
  if (error) throw new Error("No se pudo eliminar el horario");

  if (data.length > 0) await recalcularEnLinea(data[0].id_asignacion as string);
  refresh();
}
