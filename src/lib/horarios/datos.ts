import { crearClienteServidor } from "@/lib/supabase/server";

export interface Horario {
  id: string;
  idBloque: string;
  etiqueta: string | null;
  cantAyudantes: number;
}

export interface DatosHorarios {
  horarios: Horario[];
  /** Postulantes distintos por bloque (quienes marcaron ese bloque). */
  postulantesPorBloque: Record<string, number>;
}

/**
 * Horarios de una asignación y cuántos postulantes tiene cada bloque. RLS
 * entrega los horarios al encargado y a los participantes, y la
 * disponibilidad de todos solo al encargado.
 */
export async function listarHorarios(
  idAsignacion: string,
): Promise<DatosHorarios> {
  const supabase = await crearClienteServidor();
  const [horarios, marcas] = await Promise.all([
    supabase
      .from("horario")
      .select("id_horario, id_bloque, etiqueta, cant_ayudantes")
      .eq("id_asignacion", idAsignacion),
    supabase
      .from("seleccion_horario")
      .select("id_seleccion, id_horario")
      .eq("id_asignacion", idAsignacion),
  ]);
  if (horarios.error || marcas.error)
    throw new Error("No se pudieron cargar los horarios");

  const lista: Horario[] = horarios.data
    .map((h) => ({
      id: h.id_horario as string,
      idBloque: h.id_bloque as string,
      etiqueta: h.etiqueta as string | null,
      cantAyudantes: h.cant_ayudantes as number,
    }))
    .sort((a, b) =>
      (a.etiqueta ?? "").localeCompare(b.etiqueta ?? "", "es", {
        numeric: true,
      }),
    );

  const bloqueDe = new Map(lista.map((h) => [h.id, h.idBloque]));
  const porBloque = new Map<string, Set<string>>();
  for (const m of marcas.data) {
    const bloque = bloqueDe.get(m.id_horario as string);
    if (!bloque) continue;
    const set = porBloque.get(bloque) ?? new Set<string>();
    set.add(m.id_seleccion as string);
    porBloque.set(bloque, set);
  }

  return {
    horarios: lista,
    postulantesPorBloque: Object.fromEntries(
      [...porBloque].map(([bloque, set]) => [bloque, set.size]),
    ),
  };
}
