"use server";

import { refresh } from "next/cache";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import type { Traslado } from "@/lib/asignacion/planes";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

export type ResultadoAplicar = { ok: true } | { ok: false; error: string };

function valido(t: Traslado): boolean {
  return (
    esUuid(t.desde) &&
    Number.isInteger(t.cupos) &&
    t.cupos >= 1 &&
    t.cupos <= 1000 &&
    ("idHorario" in t.hacia
      ? esUuid(t.hacia.idHorario)
      : "idBloque" in t.hacia && esUuid(t.hacia.idBloque))
  );
}

/**
 * Aplica un plan completo del reporte (T26): todos sus traslados en una sola
 * transacción (aplicar_plan revisa que sea el encargado) y después recalcula
 * la asignación, que hace los movimientos de personas.
 */
export async function aplicarPlan(
  idAsignacion: string,
  traslados: Traslado[],
): Promise<ResultadoAplicar> {
  await obtenerUsuario();
  if (
    !esUuid(idAsignacion) ||
    !Array.isArray(traslados) ||
    traslados.length === 0 ||
    traslados.length > 500 ||
    !traslados.every(valido)
  )
    return { ok: false, error: "Plan no válido." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("aplicar_plan", {
    p_asignacion: idAsignacion,
    p_traslados: traslados.map((t) =>
      "idHorario" in t.hacia
        ? { desde: t.desde, horario: t.hacia.idHorario, cupos: t.cupos }
        : { desde: t.desde, bloque: t.hacia.idBloque, cupos: t.cupos },
    ),
  });
  if (error)
    return {
      ok: false,
      error: error.message.includes("Solo el encargado")
        ? "Solo el encargado puede aplicar planes."
        : error.message.includes("ya no tiene cupos") ||
            error.message.includes("ya tiene un horario")
          ? "La asignación cambió desde que generaste el reporte. Vuelve a generarlo."
          : "No se pudo aplicar el plan. Inténtalo de nuevo.",
    };

  // El cambio ya quedó guardado: recalcularEnLinea no lanza, y si no puede
  // recalcular, lo hará el próximo cambio.
  await recalcularEnLinea(idAsignacion);
  refresh();
  return { ok: true };
}
