export const LARGO_MAXIMO_NOMBRE = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Los códigos de asignación son 8 caracteres hexadecimales en mayúscula. */
const CODIGO = /^[0-9A-F]{8}$/;

export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

/** Quita espacios y guiones y pasa a mayúsculas: "7f3a 9c21" → "7F3A9C21". */
export function normalizarCodigo(valor: unknown): string {
  return typeof valor === "string"
    ? valor.replace(/[\s-]/g, "").toUpperCase()
    : "";
}

export function esCodigo(valor: string): boolean {
  return CODIGO.test(valor);
}

export function normalizarNombre(valor: unknown): string {
  return typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : "";
}

export function errorNombre(nombre: string): string | undefined {
  if (!nombre) return "Escribe un nombre.";
  if (nombre.length > LARGO_MAXIMO_NOMBRE)
    return `El nombre puede tener hasta ${LARGO_MAXIMO_NOMBRE} caracteres.`;
  return undefined;
}
