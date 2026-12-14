"use server";

import { refresh } from "next/cache";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import type { EstadoPostulante } from "@/lib/asignacion/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";
import { recalcularEnLinea } from "./en-linea";
import { MAXIMO_AYUDANTIAS } from "./limites";

export type ResultadoGuardado = { ok: true } | { ok: false; error: string };

export type ResultadoMarcar =
  | {
      ok: true;
      /** Estado tras recalcular; null si no se pudo recalcular. */
      estado: EstadoPostulante | null;
    }
  | { ok: false; error: string };

/**
 * Marca o desmarca bloques completos de la disponibilidad del usuario y
 * recalcula la asignación en línea (T21). La función marcar_bloques revisa
 * que participe en la asignación.
 */
export async function marcarBloques(
  idAsignacion: string,
  bloques: string[],
  marcar: boolean,
): Promise<ResultadoMarcar> {
  await obtenerUsuario();
  if (
    !esUuid(idAsignacion) ||
    bloques.length === 0 ||
    bloques.length > 200 ||
    !bloques.every(esUuid)
  )
    return { ok: false, error: "Cambio no válido." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("marcar_bloques", {
    p_asignacion: idAsignacion,
    p_bloques: bloques,
    p_marcar: marcar,
  });
  if (error)
    return {
      ok: false,
      error: error.message.includes("No participas")
        ? "Ya no participas en esta asignación."
        : "No se pudo guardar el último cambio. Inténtalo de nuevo.",
    };
  return { ok: true, estado: (await recalcularEnLinea(idAsignacion)).estado };
}

/** El participante abre un aviso del encargado: queda leído. */
export async function marcarAvisoLeido(
  idAviso: string,
): Promise<ResultadoGuardado> {
  await obtenerUsuario();
  if (!esUuid(idAviso)) return { ok: false, error: "Aviso no válido." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("aviso")
    .update({ leido_en: new Date().toISOString() })
    .eq("id_aviso", idAviso)
    .is("leido_en", null);
  if (error) return { ok: false, error: "No se pudo marcar el aviso." };
  return { ok: true };
}

/** El encargado cambia el máximo de ayudantías de un participante. */
export async function cambiarMaximo(
  idSeleccion: string,
  cantidad: number,
): Promise<ResultadoGuardado> {
  await obtenerUsuario();
  if (
    !esUuid(idSeleccion) ||
    !Number.isInteger(cantidad) ||
    cantidad < 1 ||
    cantidad > MAXIMO_AYUDANTIAS
  )
    return { ok: false, error: "Cantidad no válida." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("seleccion")
    .update({ cant_ayudantias: cantidad })
    .eq("id_seleccion", idSeleccion)
    .select("id_asignacion");
  if (error || data.length === 0)
    return { ok: false, error: "No se pudo guardar el máximo." };

  await recalcularEnLinea(data[0].id_asignacion as string);
  refresh();
  return { ok: true };
}
