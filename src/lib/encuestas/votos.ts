/**
 * Cuentas sobre los votos de una encuesta (B02). Los votos en bloques
 * bloqueados se guardan, pero no cuentan mientras el bloque siga bloqueado.
 */

export interface Voto {
  idRespuesta: string;
  idBloque: string;
}

/** Votos que cuentan en cada bloque: los bloqueados quedan fuera. */
export function contarVotos(
  votos: readonly Voto[],
  bloqueados: ReadonlySet<string>,
): Map<string, number> {
  const cuenta = new Map<string, number>();
  for (const v of votos)
    if (!bloqueados.has(v.idBloque))
      cuenta.set(v.idBloque, (cuenta.get(v.idBloque) ?? 0) + 1);
  return cuenta;
}

/**
 * Cuántos alumnos distintos votaron por alguno de los bloques. Es lo que se
 * advierte antes de bloquearlos.
 */
export function alumnosQueVotaron(
  votos: readonly Voto[],
  bloques: readonly string[],
): number {
  const elegidos = new Set(bloques);
  return new Set(
    votos.filter((v) => elegidos.has(v.idBloque)).map((v) => v.idRespuesta),
  ).size;
}

/** Bloques marcados que el alumno puede ver como suyos: sin los bloqueados. */
export function sinBloqueados(
  bloques: readonly string[],
  bloqueados: ReadonlySet<string>,
): string[] {
  return bloques.filter((id) => !bloqueados.has(id));
}

/** Nivel de color del mapa de calor (B03): 0 sin votos, de 1 a 4 en cuartos. */
export type NivelCalor = 0 | 1 | 2 | 3 | 4;

/**
 * Nivel proporcional a los votos respecto del total de respuestas: hasta un
 * 25 % es 1, hasta 50 % es 2, hasta 75 % es 3 y sobre eso 4. Sin votos, 0.
 */
export function nivelCalor(votos: number, total: number): NivelCalor {
  if (votos <= 0 || total <= 0) return 0;
  const nivel = Math.ceil((Math.min(votos, total) / total) * 4);
  return Math.max(1, Math.min(4, nivel)) as NivelCalor;
}

/** "7 de 12" para la celda del mapa. */
export function textoConteo(votos: number, total: number): string {
  return `${votos} de ${total}`;
}

export interface Persona {
  id: string;
  nombre: string;
}

/**
 * Quiénes pueden y quiénes no en un bloque, ordenados por nombre. Solo lo ve
 * el dueño de la encuesta.
 */
export function quienesPueden(
  votos: readonly Voto[],
  respuestas: readonly Persona[],
  idBloque: string,
): { pueden: Persona[]; noPueden: Persona[] } {
  const marcaron = new Set(
    votos.filter((v) => v.idBloque === idBloque).map((v) => v.idRespuesta),
  );
  const orden = [...respuestas].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );
  return {
    pueden: orden.filter((r) => marcaron.has(r.id)),
    noPueden: orden.filter((r) => !marcaron.has(r.id)),
  };
}
