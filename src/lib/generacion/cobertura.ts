/**
 * Cobertura de la asignación: qué porcentaje de los cupos está cubierto.
 * Separado de la vista para poder probarlo.
 */

export interface Cobertura {
  cubiertos: number;
  totales: number;
  /** Cupos sin cubrir. */
  faltan: number;
  /**
   * Porcentaje entero, redondeado hacia abajo: 100 solo si está completa,
   * para no anunciar "100 %" cuando todavía falta un cupo.
   */
  porcentaje: number;
  /** Todos los cupos cubiertos (y hay al menos uno). */
  completa: boolean;
  /** No hay cupos: todavía no hay horarios. */
  sinCupos: boolean;
}

export function calcularCobertura(
  cubiertos: number,
  totales: number,
): Cobertura {
  const t = Math.max(0, totales);
  const c = Math.min(Math.max(0, cubiertos), t);
  return {
    cubiertos: c,
    totales: t,
    faltan: t - c,
    porcentaje: t === 0 ? 0 : Math.floor((c * 100) / t),
    completa: t > 0 && c === t,
    sinCupos: t === 0,
  };
}
