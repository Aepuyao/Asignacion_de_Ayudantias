import type {
  Asignacion,
  HorarioEntrada,
  SeleccionEntrada,
} from "@/lib/asignacion/algoritmo";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface EntradaAlgoritmo {
  horarios: HorarioEntrada[];
  selecciones: SeleccionEntrada[];
  /** Resultados manuales: se mantienen al generar. */
  fijas: Asignacion[];
}

/** Lee horarios, disponibilidad, máximos y ajustes manuales de la asignación. */
export async function cargarEntrada(
  idAsignacion: string,
): Promise<EntradaAlgoritmo> {
  const supabase = await crearClienteServidor();
  const [horarios, selecciones, manuales, exclusiones] = await Promise.all([
    supabase
      .from("horario")
      .select(
        "id_horario, cant_ayudantes, bloque(id_bloque, dia, hora_inicio, hora_termino)",
      )
      .eq("id_asignacion", idAsignacion)
      .overrideTypes<
        {
          id_horario: string;
          cant_ayudantes: number;
          bloque: {
            id_bloque: string;
            dia: number;
            hora_inicio: string;
            hora_termino: string;
          };
        }[],
        { merge: false }
      >(),
    supabase
      .from("seleccion")
      .select("id_seleccion, cant_ayudantias, seleccion_horario(id_horario)")
      .eq("id_asignacion", idAsignacion)
      .overrideTypes<
        {
          id_seleccion: string;
          cant_ayudantias: number;
          seleccion_horario: { id_horario: string }[];
        }[],
        { merge: false }
      >(),
    supabase
      .from("resultado")
      .select("id_seleccion, id_horario")
      .eq("id_asignacion", idAsignacion)
      .eq("origen", "manual"),
    supabase
      .from("exclusion")
      .select("id_seleccion, id_horario")
      .eq("id_asignacion", idAsignacion),
  ]);
  if (
    horarios.error ||
    selecciones.error ||
    manuales.error ||
    exclusiones.error
  )
    throw new Error("No se pudieron cargar los datos de la asignación");

  const excluidos = new Set(
    exclusiones.data.map((e) => `${e.id_seleccion}|${e.id_horario}`),
  );

  return {
    horarios: horarios.data.map((h) => ({
      id: h.id_horario,
      idBloque: h.bloque.id_bloque,
      dia: h.bloque.dia,
      horaInicio: h.bloque.hora_inicio,
      horaTermino: h.bloque.hora_termino,
      cantAyudantes: h.cant_ayudantes,
    })),
    selecciones: selecciones.data.map((s) => ({
      id: s.id_seleccion,
      cantAyudantias: s.cant_ayudantias,
      // Las quitas manuales se respetan: esa persona no vuelve a ese horario.
      horarios: s.seleccion_horario
        .map((sh) => sh.id_horario)
        .filter((h) => !excluidos.has(`${s.id_seleccion}|${h}`)),
    })),
    fijas: manuales.data.map((m) => ({
      idSeleccion: m.id_seleccion as string,
      idHorario: m.id_horario as string,
    })),
  };
}

export interface EstadoGeneracion {
  /** Fecha de la última generación, o null si nunca se generó. */
  generadaEn: string | null;
  cuposCubiertos: number;
  cuposTotales: number;
  /** Resultados automáticos y manuales guardados. */
  automaticos: number;
  manuales: number;
  /** Participantes que cambiaron su disponibilidad después de generar. */
  cambiosDespues: number;
}

/** Estado de la generación para mostrarlo al encargado. */
export async function obtenerEstadoGeneracion(
  idAsignacion: string,
): Promise<EstadoGeneracion> {
  const supabase = await crearClienteServidor();
  const [asignacion, horarios, resultados, selecciones] = await Promise.all([
    supabase
      .from("asignacion")
      .select("generada_en")
      .eq("id_asignacion", idAsignacion)
      .single(),
    supabase
      .from("horario")
      .select("id_horario, cant_ayudantes")
      .eq("id_asignacion", idAsignacion),
    supabase
      .from("resultado")
      .select("id_horario, origen")
      .eq("id_asignacion", idAsignacion),
    supabase
      .from("seleccion")
      .select("disponibilidad_en")
      .eq("id_asignacion", idAsignacion),
  ]);
  if (
    asignacion.error ||
    horarios.error ||
    resultados.error ||
    selecciones.error
  )
    throw new Error("No se pudo cargar el estado de la asignación");

  const generadaEn = asignacion.data.generada_en as string | null;
  const porHorario = new Map<string, number>();
  for (const r of resultados.data)
    porHorario.set(
      r.id_horario as string,
      (porHorario.get(r.id_horario as string) ?? 0) + 1,
    );

  let cuposCubiertos = 0;
  let cuposTotales = 0;
  for (const h of horarios.data) {
    const cupos = h.cant_ayudantes as number;
    cuposTotales += cupos;
    cuposCubiertos += Math.min(
      cupos,
      porHorario.get(h.id_horario as string) ?? 0,
    );
  }

  const manuales = resultados.data.filter((r) => r.origen === "manual").length;
  const generada = generadaEn ? new Date(generadaEn).getTime() : null;
  return {
    generadaEn,
    cuposCubiertos,
    cuposTotales,
    automaticos: resultados.data.length - manuales,
    manuales,
    cambiosDespues:
      generada === null
        ? 0
        : selecciones.data.filter(
            (s) =>
              s.disponibilidad_en &&
              new Date(s.disponibilidad_en as string).getTime() > generada,
          ).length,
  };
}
