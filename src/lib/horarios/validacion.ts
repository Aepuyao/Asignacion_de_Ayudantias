export const MAXIMO_AYUDANTES = 20;
export const LARGO_MAXIMO_ETIQUETA = 40;

export interface DatosHorario {
  etiqueta: string | null;
  cantAyudantes: number;
}

export type ErroresHorario = Partial<
  Record<"etiqueta" | "cantAyudantes", string>
>;

/** Lee y valida la etiqueta (opcional) y la cantidad de ayudantes. */
export function leerHorario(formulario: FormData): {
  datos: DatosHorario;
  errores: ErroresHorario;
} {
  const etiquetaCruda = formulario.get("etiqueta");
  const etiqueta =
    typeof etiquetaCruda === "string"
      ? etiquetaCruda.trim().replace(/\s+/g, " ")
      : "";
  const cantidadCruda = formulario.get("cantAyudantes");
  const cantidad =
    typeof cantidadCruda === "string" && /^\d+$/.test(cantidadCruda.trim())
      ? Number(cantidadCruda.trim())
      : NaN;

  const errores: ErroresHorario = {};
  if (etiqueta.length > LARGO_MAXIMO_ETIQUETA)
    errores.etiqueta = `La etiqueta puede tener hasta ${LARGO_MAXIMO_ETIQUETA} caracteres.`;
  if (!Number.isInteger(cantidad) || cantidad < 1)
    errores.cantAyudantes = "Debe ser al menos 1 ayudante.";
  else if (cantidad > MAXIMO_AYUDANTES)
    errores.cantAyudantes = `Pueden ser hasta ${MAXIMO_AYUDANTES} ayudantes.`;

  return {
    datos: { etiqueta: etiqueta || null, cantAyudantes: cantidad },
    errores,
  };
}

export interface ResumenBloque {
  horarios: number;
  cupos: number;
  postulantes: number;
}

/**
 * Un bloque tiene postulantes suficientes si quienes lo marcaron alcanzan
 * para todos sus cupos. Nadie puede tomar dos horarios del mismo bloque, así
 * que se compara con el total de cupos del bloque.
 */
export function postulantesSuficientes(r: ResumenBloque): boolean {
  return r.postulantes >= r.cupos;
}
