import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface MiDisponibilidad {
  /** Bloques que el participante marcó. */
  marcados: string[];
  /** Cantidad de horarios por bloque (los bloques sin horarios no aparecen). */
  horariosPorBloque: Record<string, number>;
  /** Máximo de ayudantías que puede recibir (lo define el encargado). */
  cantAyudantias: number;
  /** Si el encargado ya generó la asignación (hay resultados). */
  generada: boolean;
}

/** Disponibilidad del usuario actual como participante de la asignación. */
export async function obtenerMiDisponibilidad(
  idAsignacion: string,
): Promise<MiDisponibilidad> {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const [horarios, seleccion, resultados] = await Promise.all([
    supabase
      .from("horario")
      .select("id_horario, id_bloque")
      .eq("id_asignacion", idAsignacion),
    supabase
      .from("seleccion")
      .select("cant_ayudantias, seleccion_horario(id_horario)")
      .eq("id_asignacion", idAsignacion)
      .eq("id_usuario", usuario.id)
      .maybeSingle()
      .overrideTypes<
        {
          cant_ayudantias: number;
          seleccion_horario: { id_horario: string }[];
        },
        { merge: false }
      >(),
    supabase
      .from("resultado")
      .select("id_horario", { count: "exact", head: true })
      .eq("id_asignacion", idAsignacion),
  ]);
  if (horarios.error || seleccion.error || resultados.error)
    throw new Error("No se pudo cargar tu disponibilidad");

  const bloqueDe = new Map<string, string>();
  const horariosPorBloque: Record<string, number> = {};
  for (const h of horarios.data) {
    bloqueDe.set(h.id_horario as string, h.id_bloque as string);
    horariosPorBloque[h.id_bloque as string] =
      (horariosPorBloque[h.id_bloque as string] ?? 0) + 1;
  }

  const marcados = new Set<string>();
  for (const { id_horario } of seleccion.data?.seleccion_horario ?? []) {
    const bloque = bloqueDe.get(id_horario);
    if (bloque) marcados.add(bloque);
  }

  return {
    marcados: [...marcados],
    horariosPorBloque,
    cantAyudantias: seleccion.data?.cant_ayudantias ?? 1,
    generada: (resultados.count ?? 0) > 0,
  };
}
