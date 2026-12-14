"use server";

import { refresh } from "next/cache";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

export type ResultadoAjuste = { ok: true } | { ok: false; error: string };

async function ajustar(
  funcion: "agregar_ayudante" | "quitar_ayudante",
  idHorario: string,
  idSeleccion: string,
): Promise<ResultadoAjuste> {
  await obtenerUsuario();
  if (!esUuid(idHorario) || !esUuid(idSeleccion))
    return { ok: false, error: "Ajuste no válido." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc(funcion, {
    p_horario: idHorario,
    p_seleccion: idSeleccion,
  });
  if (error) {
    if (error.message.includes("ya tiene un horario en ese bloque"))
      return {
        ok: false,
        error: "Esa persona ya tiene otro horario en este bloque.",
      };
    if (error.message.includes("Solo el encargado"))
      return { ok: false, error: "Solo el encargado puede ajustar." };
    return { ok: false, error: "No se pudo guardar el ajuste." };
  }

  // Un cupo que se libera (o se ocupa) cambia la asignación en línea.
  const { data } = await supabase
    .from("horario")
    .select("id_asignacion")
    .eq("id_horario", idHorario)
    .maybeSingle();
  if (data) await recalcularEnLinea(data.id_asignacion as string);
  refresh();
  return { ok: true };
}

/** Agrega a una persona a un horario como ajuste manual. */
export async function agregarAyudante(
  idHorario: string,
  idSeleccion: string,
): Promise<ResultadoAjuste> {
  return ajustar("agregar_ayudante", idHorario, idSeleccion);
}

/** Quita a una persona de un horario; al regenerar no vuelve a él. */
export async function quitarAyudante(
  idHorario: string,
  idSeleccion: string,
): Promise<ResultadoAjuste> {
  return ajustar("quitar_ayudante", idHorario, idSeleccion);
}
