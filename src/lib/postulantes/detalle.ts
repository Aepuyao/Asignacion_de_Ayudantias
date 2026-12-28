/**
 * Detalle de la disponibilidad de un postulante (B07), separado de la
 * lectura de datos para poder probarlo: cada bloque marcado o asignado una
 * sola vez, ordenado por día y hora.
 */

import type { BloqueGrilla } from "@/lib/grilla";

export interface HorarioDeBloque {
  id: string;
  idBloque: string;
  /** "Paralelo 1". */
  etiqueta: string | null;
}

export interface BloqueDetalle extends BloqueGrilla {
  /** El postulante marcó el bloque. */
  marcado: boolean;
  /** El bloque tiene horarios del encargado; si no, es una propuesta. */
  conHorarios: boolean;
  /** Horarios del bloque en que quedó el postulante. */
  asignado: { etiqueta: string | null; manual: boolean }[];
}

export interface ResumenDetalle {
  bloques: BloqueDetalle[];
  /** Bloques marcados que tienen horarios. */
  conHorarios: number;
  /** Bloques marcados sin horario (propuestos por el postulante). */
  propuestos: number;
  /** Ayudantías en que quedó. */
  asignadas: number;
}

function minutos(hora: string): number {
  const [h, m] = hora.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * Junta los bloques de la planilla con lo que marcó el postulante y los
 * horarios en que quedó. Incluye los bloques asignados que no marcó (un
 * ajuste manual del encargado puede ponerlo fuera de su disponibilidad).
 */
export function armarDetalle(
  bloques: readonly BloqueGrilla[],
  marcados: ReadonlySet<string>,
  horarios: readonly HorarioDeBloque[],
  resultados: readonly { idHorario: string; manual: boolean }[],
): ResumenDetalle {
  const conHorario = new Set(horarios.map((h) => h.idBloque));
  const horarioPorId = new Map(horarios.map((h) => [h.id, h]));
  const asignadoPorBloque = new Map<string, BloqueDetalle["asignado"]>();
  for (const r of resultados) {
    const h = horarioPorId.get(r.idHorario);
    if (!h) continue;
    const lista = asignadoPorBloque.get(h.idBloque) ?? [];
    lista.push({ etiqueta: h.etiqueta, manual: r.manual });
    asignadoPorBloque.set(h.idBloque, lista);
  }

  const detalle = bloques
    .filter((b) => marcados.has(b.id) || asignadoPorBloque.has(b.id))
    .map((b) => ({
      ...b,
      marcado: marcados.has(b.id),
      conHorarios: conHorario.has(b.id),
      asignado: (asignadoPorBloque.get(b.id) ?? []).sort((x, y) =>
        (x.etiqueta ?? "").localeCompare(y.etiqueta ?? "", "es", {
          numeric: true,
        }),
      ),
    }))
    .sort(
      (a, b) =>
        a.dia - b.dia ||
        minutos(a.horaInicio) - minutos(b.horaInicio) ||
        minutos(a.horaTermino) - minutos(b.horaTermino),
    );

  const marcadosDetalle = detalle.filter((b) => b.marcado);
  return {
    bloques: detalle,
    conHorarios: marcadosDetalle.filter((b) => b.conHorarios).length,
    propuestos: marcadosDetalle.filter((b) => !b.conHorarios).length,
    asignadas: detalle.reduce((n, b) => n + b.asignado.length, 0),
  };
}
