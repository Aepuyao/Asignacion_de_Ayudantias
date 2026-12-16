/**
 * Sugerencia de horarios (B04): los mejores bloques para hacer la ayudantía
 * según las respuestas de la encuesta, para uno o dos paralelos.
 *
 * - Un paralelo: los bloques con más alumnos disponibles.
 * - Dos paralelos: los pares de bloques que maximizan los alumnos que pueden
 *   ir a al menos uno. Con pocos bloques (la USM tiene 38) se revisan todos
 *   los pares.
 *
 * Función pura, sin acceso a datos, para poder probarla.
 */

import type { BloqueGrilla } from "@/lib/grilla";
import type { Persona, Voto } from "./votos";

export const SUGERENCIAS_POR_DEFECTO = 3;
export const MAXIMO_SUGERENCIAS = 10;

export interface Sugerencia {
  /** Uno o dos bloques, ordenados por día y hora. */
  bloques: string[];
  /** Alumnos que pueden ir a al menos uno de los bloques. */
  cubiertos: number;
  total: number;
  /** Quienes no pueden ir a ninguno, ordenados por nombre. */
  noPueden: Persona[];
}

interface Entrada {
  bloques: readonly BloqueGrilla[];
  bloqueados: ReadonlySet<string>;
  votos: readonly Voto[];
  respuestas: readonly Persona[];
  paralelos: 1 | 2;
  cantidad: number;
}

/** "8:15" o "08:15:00" → minutos desde medianoche. */
function minutos(hora: string): number {
  const [h, m] = hora.split(":");
  return Number(h) * 60 + Number(m);
}

/** Orden de los bloques por día y hora de inicio. */
function compararBloques(a: BloqueGrilla, b: BloqueGrilla): number {
  return (
    a.dia - b.dia ||
    minutos(a.horaInicio) - minutos(b.horaInicio) ||
    minutos(a.horaTermino) - minutos(b.horaTermino)
  );
}

/** Dos bloques se topan si son el mismo día y sus horarios se cruzan. */
export function seTopan(a: BloqueGrilla, b: BloqueGrilla): boolean {
  return (
    a.dia === b.dia &&
    minutos(a.horaInicio) < minutos(b.horaTermino) &&
    minutos(b.horaInicio) < minutos(a.horaTermino)
  );
}

export function sugerirHorarios({
  bloques,
  bloqueados,
  votos,
  respuestas,
  paralelos,
  cantidad,
}: Entrada): Sugerencia[] {
  const total = respuestas.length;
  const x = Math.max(1, Math.min(MAXIMO_SUGERENCIAS, Math.floor(cantidad)));
  if (total === 0) return [];

  // Quiénes pueden en cada bloque útil: no bloqueado y con al menos un voto.
  const ids = new Set(respuestas.map((r) => r.id));
  const pueden = new Map<string, Set<string>>();
  for (const v of votos) {
    if (bloqueados.has(v.idBloque) || !ids.has(v.idRespuesta)) continue;
    const conjunto = pueden.get(v.idBloque) ?? new Set<string>();
    conjunto.add(v.idRespuesta);
    pueden.set(v.idBloque, conjunto);
  }
  const utiles = bloques
    .filter((b) => !bloqueados.has(b.id) && (pueden.get(b.id)?.size ?? 0) > 0)
    .sort(compararBloques);

  const orden = [...respuestas].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );
  const sugerencia = (elegidos: BloqueGrilla[], cubren: Set<string>) => ({
    bloques: elegidos.map((b) => b.id),
    cubiertos: cubren.size,
    total,
    noPueden: orden.filter((r) => !cubren.has(r.id)),
  });

  if (paralelos === 1)
    // sort es estable: con empate se mantiene el orden por día y hora.
    return [...utiles]
      .sort((a, b) => pueden.get(b.id)!.size - pueden.get(a.id)!.size)
      .slice(0, x)
      .map((b) => sugerencia([b], pueden.get(b.id)!));

  const pares: {
    a: BloqueGrilla;
    b: BloqueGrilla;
    cubren: Set<string>;
    diferencia: number;
  }[] = [];
  for (let i = 0; i < utiles.length; i++)
    for (let j = i + 1; j < utiles.length; j++) {
      const a = utiles[i];
      const b = utiles[j];
      if (seTopan(a, b)) continue;
      const enA = pueden.get(a.id)!;
      const enB = pueden.get(b.id)!;
      let soloA = 0;
      for (const r of enA) if (!enB.has(r)) soloA++;
      let soloB = 0;
      for (const r of enB) if (!enA.has(r)) soloB++;
      pares.push({
        a,
        b,
        cubren: new Set([...enA, ...enB]),
        diferencia: Math.abs(soloA - soloB),
      });
    }

  // Más cubiertos primero; con empate, el que reparte mejor; si sigue, por
  // día y hora (los pares ya se generaron en ese orden y sort es estable).
  return pares
    .sort(
      (p, q) => q.cubren.size - p.cubren.size || p.diferencia - q.diferencia,
    )
    .slice(0, x)
    .map((p) => sugerencia([p.a, p.b], p.cubren));
}

/** "11 de 12, 92 %". */
export function textoCobertura(cubiertos: number, total: number): string {
  const porcentaje = total === 0 ? 0 : Math.round((cubiertos / total) * 100);
  return `${cubiertos} de ${total}, ${porcentaje} %`;
}
