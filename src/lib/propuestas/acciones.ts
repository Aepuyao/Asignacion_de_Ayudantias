"use server";

import { refresh } from "next/cache";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import { recalcularEnLinea } from "@/lib/disponibilidad/en-linea";
import { desdeCampoFecha } from "@/lib/fechas";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Lo necesario para aplicar una propuesta del reporte. */
export type AccionPropuesta =
  | { tipo: "traspasar"; desde: string; hacia: string }
  | { tipo: "bloquePropuesto"; desde: string; idBloque: string }
  | { tipo: "fueraDeDisponibilidad"; idHorario: string; idSeleccion: string }
  | {
      tipo: "avisar";
      personas: { idSeleccion: string; bloques: string[] }[];
    }
  | { tipo: "bajarCupo"; idHorario: string };

export interface OpcionesAplicar {
  /**
   * Solo para avisar: cambiar el plazo. `valor` es el texto del campo
   * datetime-local ("2026-12-20T23:59") en hora de Chile; vacío lo quita.
   */
  plazo?: { valor: string };
}

export type ResultadoAplicar = { ok: true } | { ok: false; error: string };

function valida(a: AccionPropuesta): boolean {
  switch (a.tipo) {
    case "traspasar":
      return esUuid(a.desde) && esUuid(a.hacia);
    case "bloquePropuesto":
      return esUuid(a.desde) && esUuid(a.idBloque);
    case "fueraDeDisponibilidad":
      return esUuid(a.idHorario) && esUuid(a.idSeleccion);
    case "avisar":
      return (
        a.personas.length > 0 &&
        a.personas.length <= 500 &&
        a.personas.every(
          (p) =>
            esUuid(p.idSeleccion) &&
            p.bloques.length > 0 &&
            p.bloques.length <= 100 &&
            p.bloques.every(esUuid),
        )
      );
    case "bajarCupo":
      return esUuid(a.idHorario);
    default:
      return false;
  }
}

/**
 * Aplica una propuesta del reporte (T23) y recalcula la asignación. Cada
 * función de la base de datos es atómica y revisa que sea el encargado.
 */
export async function aplicarPropuesta(
  idAsignacion: string,
  accion: AccionPropuesta,
  opciones: OpcionesAplicar = {},
): Promise<ResultadoAplicar> {
  await obtenerUsuario();
  // Se convierte aquí y no en el navegador, para no depender de su zona.
  const textoPlazo = opciones.plazo?.valor ?? "";
  const plazo = textoPlazo ? desdeCampoFecha(textoPlazo) : null;
  if (!esUuid(idAsignacion) || !valida(accion))
    return { ok: false, error: "Propuesta no válida." };
  if (textoPlazo !== "" && plazo === null)
    return { ok: false, error: "La fecha del plazo no es válida." };

  const supabase = await crearClienteServidor();
  const { error } = await (() => {
    switch (accion.tipo) {
      case "traspasar":
        return supabase.rpc("traspasar_cupo", {
          p_desde: accion.desde,
          p_hacia: accion.hacia,
        });
      case "bloquePropuesto":
        return supabase.rpc("traspasar_a_bloque", {
          p_desde: accion.desde,
          p_bloque: accion.idBloque,
        });
      case "fueraDeDisponibilidad":
        return supabase.rpc("asignar_fuera_de_disponibilidad", {
          p_horario: accion.idHorario,
          p_seleccion: accion.idSeleccion,
        });
      case "avisar":
        return supabase.rpc("avisar_postulantes", {
          p_asignacion: idAsignacion,
          p_avisos: accion.personas.map((p) => ({
            s: p.idSeleccion,
            bloques: p.bloques,
          })),
          p_cambiar_plazo: opciones.plazo !== undefined,
          p_plazo: plazo,
        });
      case "bajarCupo":
        return supabase.rpc("bajar_cupo", { p_horario: accion.idHorario });
    }
  })();
  if (error)
    return {
      ok: false,
      error: error.message.includes("Solo el encargado")
        ? "Solo el encargado puede aplicar propuestas."
        : error.message.includes("ya no tiene cupos")
          ? "El horario ya no tiene cupos. Revisa el reporte actualizado."
          : "No se pudo aplicar la propuesta. Inténtalo de nuevo.",
    };

  // El cambio ya quedó guardado: recalcularEnLinea no lanza, y si no puede
  // recalcular, lo hará el próximo cambio.
  await recalcularEnLinea(idAsignacion);
  refresh();
  return { ok: true };
}
