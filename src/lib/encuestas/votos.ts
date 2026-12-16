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
