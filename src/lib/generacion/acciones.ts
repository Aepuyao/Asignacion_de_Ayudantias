"use server";

import { refresh } from "next/cache";
import { asignar } from "@/lib/asignacion/algoritmo";
import { obtenerAsignacion } from "@/lib/asignaciones/datos";
import { crearClienteServidor } from "@/lib/supabase/server";
import { cargarEntrada } from "./datos";

export interface EstadoGenerar {
  ok?: boolean;
  error?: string;
}

/**
 * Ejecuta el algoritmo con los datos actuales y guarda el resultado. Solo el
 * encargado puede hacerlo: se revisa aquí y de nuevo en guardar_asignacion.
 */
export async function generarAsignacion(
  _anterior: EstadoGenerar,
  formulario: FormData,
): Promise<EstadoGenerar> {
  const id = String(formulario.get("asignacion") ?? "");
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion || asignacion.rol !== "encargado")
    return { error: "Solo el encargado puede generar la asignación." };

  const { horarios, selecciones, fijas } = await cargarEntrada(asignacion.id);
  if (horarios.length === 0)
    return { error: "Agrega al menos un horario antes de generar." };

  const resultado = asignar(horarios, selecciones, fijas);

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("guardar_asignacion", {
    p_asignacion: asignacion.id,
    p_resultados: resultado.asignaciones.map((a) => ({
      id_seleccion: a.idSeleccion,
      id_horario: a.idHorario,
    })),
  });
  if (error)
    return { error: "No se pudo guardar la asignación. Inténtalo de nuevo." };

  refresh();
  return { ok: true };
}
