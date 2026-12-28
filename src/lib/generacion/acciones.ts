"use server";

import { refresh } from "next/cache";
import { obtenerAsignacion } from "@/lib/asignaciones/datos";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface EstadoGuardar {
  ok?: boolean;
  error?: string;
}

/**
 * Guarda la asignación: la recalcula en línea a partir de la actual (nadie
 * pierde lo que ya tenía, T21) y registra la fecha (`generada_en`), con lo
 * que los participantes pasan a ver sus horarios. Después sigue ajustándose
 * sola. Solo el encargado.
 */
export async function guardarAsignacion(
  _anterior: EstadoGuardar,
  formulario: FormData,
): Promise<EstadoGuardar> {
  const id = String(formulario.get("asignacion") ?? "");
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion || asignacion.rol !== "encargado")
    return { error: "Solo el encargado puede guardar la asignación." };

  const supabase = await crearClienteServidor();
  const horarios = await supabase
    .from("horario")
    .select("id_horario", { count: "exact", head: true })
    .eq("id_asignacion", asignacion.id);
  if (horarios.error)
    return {
      error: "No se pudieron revisar los horarios. Inténtalo de nuevo.",
    };
  if (!horarios.count)
    return { error: "Agrega al menos un horario antes de guardar." };

  // recalcularEnLinea no lanza: registra la causa en el servidor.
  const { guardado } = await recalcularEnLinea(asignacion.id);
  if (!guardado)
    return {
      error:
        "No se pudo recalcular la asignación. No se guardó nada; inténtalo de nuevo.",
    };

  // La asignación en línea ya quedó al día (lo mismo pasa con cada cambio de
  // disponibilidad); guardar solo la publica a los participantes.
  const { data, error } = await supabase
    .from("asignacion")
    .update({ generada_en: new Date().toISOString() })
    .eq("id_asignacion", asignacion.id)
    .select("id_asignacion");
  if (error || data.length === 0) {
    refresh();
    return {
      error:
        "La asignación se recalculó, pero no se pudo publicar a los participantes. Inténtalo de nuevo.",
    };
  }

  refresh();
  return { ok: true };
}
