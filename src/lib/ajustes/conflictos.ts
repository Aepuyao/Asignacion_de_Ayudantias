import { chocan } from "../asignacion/algoritmo";

/**
 * Conflictos al agregar a mano a una persona en un horario (T15). Solo
 * "mismo-bloque" impide el ajuste (la base de datos lo rechaza); los demás
 * son advertencias y el encargado decide.
 */

export interface HorarioAjuste {
  id: string;
  idBloque: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
  cupos: number;
  /** Selecciones asignadas a este horario. */
  asignados: readonly string[];
}

export interface CandidatoAjuste {
  idSeleccion: string;
  maximo: number;
  /** Horarios que la persona marcó como disponibles. */
  disponibles: readonly string[];
}

export type Conflicto =
  | { tipo: "mismo-bloque"; idHorario: string }
  | { tipo: "choque"; idHorario: string }
  | { tipo: "no-disponible" }
  | { tipo: "maximo"; asignados: number; maximo: number }
  | { tipo: "excluido" };

export const claveExclusion = (idSeleccion: string, idHorario: string) =>
  `${idSeleccion}|${idHorario}`;

export function conflictosAlAgregar(
  horario: HorarioAjuste,
  candidato: CandidatoAjuste,
  todos: readonly HorarioAjuste[],
  exclusiones: ReadonlySet<string> = new Set(),
): Conflicto[] {
  const conflictos: Conflicto[] = [];
  const comoEntrada = (h: HorarioAjuste) => ({ ...h, cantAyudantes: h.cupos });
  const otros = todos.filter(
    (o) => o.id !== horario.id && o.asignados.includes(candidato.idSeleccion),
  );

  for (const o of otros) {
    if (o.idBloque === horario.idBloque)
      conflictos.push({ tipo: "mismo-bloque", idHorario: o.id });
    else if (chocan(comoEntrada(o), comoEntrada(horario)))
      conflictos.push({ tipo: "choque", idHorario: o.id });
  }
  if (!candidato.disponibles.includes(horario.id))
    conflictos.push({ tipo: "no-disponible" });
  if (otros.length >= candidato.maximo)
    conflictos.push({
      tipo: "maximo",
      asignados: otros.length,
      maximo: candidato.maximo,
    });
  if (exclusiones.has(claveExclusion(candidato.idSeleccion, horario.id)))
    conflictos.push({ tipo: "excluido" });
  return conflictos;
}

/** Si algún conflicto impide agregar a la persona. */
export function bloquea(conflictos: readonly Conflicto[]): boolean {
  return conflictos.some((c) => c.tipo === "mismo-bloque");
}

/** El horario ya tiene todos sus cupos ocupados. */
export function cupoLleno(horario: HorarioAjuste): boolean {
  return horario.asignados.length >= horario.cupos;
}
