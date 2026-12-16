import { esUuid, normalizarNombre } from "../asignaciones/validacion";

/**
 * Validación de las respuestas de los alumnos (B01). La base de datos repite
 * estas reglas en responder_encuesta; aquí se revisan antes para mostrar un
 * mensaje claro.
 */

/** Largo máximo del nombre del alumno (igual que en la base de datos). */
export const LARGO_MAXIMO_NOMBRE_ALUMNO = 60;

/** Respuestas por encuesta (función maximo_respuestas). */
export const MAXIMO_RESPUESTAS = 300;

/** Bloques por respuesta: una planilla no tiene más. */
export const MAXIMO_BLOQUES = 200;

/** Cuánto recuerda el navegador la respuesta del alumno: 180 días. */
export const DURACION_COOKIE = 60 * 60 * 24 * 180;

export { normalizarNombre };

export function errorNombreAlumno(nombre: string): string | undefined {
  if (!nombre) return "Escribe tu nombre.";
  if (nombre.length > LARGO_MAXIMO_NOMBRE_ALUMNO)
    return `Tu nombre puede tener hasta ${LARGO_MAXIMO_NOMBRE_ALUMNO} caracteres.`;
  return undefined;
}

/** Ids de bloque válidos y sin repetir, o null si alguno no sirve. */
export function normalizarBloques(valor: unknown): string[] | null {
  if (!Array.isArray(valor) || valor.length > MAXIMO_BLOQUES) return null;
  if (!valor.every(esUuid)) return null;
  return [...new Set(valor.map((id) => id.toLowerCase()))];
}

/**
 * Cookie con el token de la respuesta del alumno. Hay una por encuesta, así
 * que el mismo navegador puede responder varias encuestas.
 */
export function nombreCookie(codigo: string): string {
  return `encuesta_${codigo}`;
}
