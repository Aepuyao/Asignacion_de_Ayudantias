"use server";

import { refresh } from "next/cache";
import { obtenerAsignacion } from "@/lib/asignaciones/datos";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface EstadoGenerar {
  ok?: boolean;
  error?: string;
}

/**
 * Genera la asignación: la recalcula en línea a partir de la actual (nadie
 * pierde lo que ya tenía, T21) y registra la fecha, con lo que los
 * participantes pasan a ver sus horarios. Solo el encargado.
 */
export async function generarAsignacion(
  _anterior: EstadoGenerar,
  formulario: FormData,
): Promise<EstadoGenerar> {
  const id = String(formulario.get("asignacion") ?? "");
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion || asignacion.rol !== "encargado")
    return { error: "Solo el encargado puede generar la asignación." };

  const supabase = await crearClienteServidor();
  const { count } = await supabase
    .from("horario")
    .select("id_horario", { count: "exact", head: true })
    .eq("id_asignacion", asignacion.id);
  if (!count) return { error: "Agrega al menos un horario antes de generar." };

  const { guardado } = await recalcularEnLinea(asignacion.id).catch(() => ({
    guardado: false,
  }));
  if (!guardado)
    return { error: "No se pudo generar la asignación. Inténtalo de nuevo." };
  const { data, error } = await supabase
    .from("asignacion")
    .update({ generada_en: new Date().toISOString() })
    .eq("id_asignacion", asignacion.id)
    .select("id_asignacion");
  if (error || data.length === 0)
    return { error: "No se pudo generar la asignación. Inténtalo de nuevo." };

  refresh();
  return { ok: true };
}
