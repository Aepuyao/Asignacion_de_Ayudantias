import { obtenerUsuario } from "@/lib/auth/usuario";
import { esUuid } from "@/lib/asignaciones/validacion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { UsoBloque } from "./validacion";

/**
 * Lecturas de planillas propias (B05). Los usos se cuentan con funciones de
 * la base de datos porque una planilla también la pueden usar asignaciones
 * de otras personas, que RLS no deja ver.
 */

export interface ResumenPlanilla {
  id: string;
  nombre: string;
  bloques: number;
  asignaciones: number;
  encuestas: number;
}

interface FilaResumen {
  id_planilla: string;
  nombre: string;
  bloques: number;
  asignaciones: number;
  encuestas: number;
}

function aResumen(f: FilaResumen): ResumenPlanilla {
  return {
    id: f.id_planilla,
    nombre: f.nombre,
    bloques: f.bloques,
    asignaciones: f.asignaciones,
    encuestas: f.encuestas,
  };
}

/** Planillas propias del usuario, por nombre, con sus usos. */
export async function listarMisPlanillas(): Promise<ResumenPlanilla[]> {
  await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("mis_planillas");
  if (error) throw new Error("No se pudieron cargar las planillas");
  return (data as FilaResumen[]).map(aResumen);
}

/** Una planilla propia; null si no existe o es de otra persona. */
export async function obtenerMiPlanilla(
  id: string,
): Promise<ResumenPlanilla | null> {
  if (!esUuid(id)) return null;
  return (await listarMisPlanillas()).find((p) => p.id === id) ?? null;
}

/** Uso de cada bloque de una planilla propia, por id de bloque. */
export async function usoBloques(
  idPlanilla: string,
): Promise<Record<string, UsoBloque>> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("uso_bloques", {
    p_planilla: idPlanilla,
  });
  if (error) throw new Error("No se pudo cargar el uso de los bloques");
  const uso: Record<string, UsoBloque> = {};
  for (const f of data as (UsoBloque & { id_bloque: string })[])
    uso[f.id_bloque] = {
      horarios: f.horarios,
      marcas: f.marcas,
      votos: f.votos,
    };
  return uso;
}
