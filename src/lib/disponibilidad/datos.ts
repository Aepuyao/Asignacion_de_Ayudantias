import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface ResumenBloque {
  cupos: number;
  /** Personas que marcaron el bloque, incluido el usuario actual. */
  postulantes: number;
}

export interface MiDisponibilidad {
  /** Bloques que el participante marcó. */
  marcados: string[];
  /** Cupos y postulantes por bloque (los bloques sin horarios no aparecen). */
  resumenPorBloque: Record<string, ResumenBloque>;
  /** Bloques en que el participante quedó elegido tras la generación. */
  elegidos: string[];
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
  const [horarios, resumen, seleccion, resultados] = await Promise.all([
    supabase
      .from("horario")
      .select("id_horario, id_bloque")
      .eq("id_asignacion", idAsignacion),
    supabase.rpc("resumen_bloques", { p_asignacion: idAsignacion }),
    supabase
      .from("seleccion")
      .select(
        "cant_ayudantias, seleccion_horario(id_horario), resultado(id_horario)",
      )
      .eq("id_asignacion", idAsignacion)
      .eq("id_usuario", usuario.id)
      .maybeSingle()
      .overrideTypes<
        {
          cant_ayudantias: number;
          seleccion_horario: { id_horario: string }[];
          resultado: { id_horario: string }[];
        },
        { merge: false }
      >(),
    supabase
      .from("resultado")
      .select("id_horario", { count: "exact", head: true })
      .eq("id_asignacion", idAsignacion),
  ]);
  if (horarios.error || resumen.error || seleccion.error || resultados.error)
    throw new Error("No se pudo cargar tu disponibilidad");

  const bloqueDe = new Map(
    horarios.data.map((h) => [h.id_horario as string, h.id_bloque as string]),
  );
  const resumenPorBloque: Record<string, ResumenBloque> = {};
  for (const r of resumen.data as {
    id_bloque: string;
    cupos: number;
    postulantes: number;
  }[])
    resumenPorBloque[r.id_bloque] = {
      cupos: r.cupos,
      postulantes: r.postulantes,
    };

  const marcados = new Set<string>();
  for (const { id_horario } of seleccion.data?.seleccion_horario ?? []) {
    const bloque = bloqueDe.get(id_horario);
    if (bloque) marcados.add(bloque);
  }

  return {
    marcados: [...marcados],
    resumenPorBloque,
    elegidos: [
      ...new Set(
        (seleccion.data?.resultado ?? []).flatMap(
          (r) => bloqueDe.get(r.id_horario) ?? [],
        ),
      ),
    ],
    cantAyudantias: seleccion.data?.cant_ayudantias ?? 1,
    generada: (resultados.count ?? 0) > 0,
  };
}
