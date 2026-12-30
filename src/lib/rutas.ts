/** Páginas que se ven sin iniciar sesión. */
export const RUTAS_PUBLICAS = ["/", "/ingreso", "/registro", "/recuperar"];

/**
 * Prefijos públicos: enlaces de los correos (confirmación y recuperación) y encuestas para alumnos, que
 * responden sin cuenta (B01).
 */
export const PREFIJOS_PUBLICOS = ["/auth/", "/encuesta/"];

/** Adonde va el usuario después de ingresar. */
export const INICIO = "/asignaciones";

export function esRutaPublica(ruta: string): boolean {
  return (
    RUTAS_PUBLICAS.includes(ruta) ||
    PREFIJOS_PUBLICOS.some((prefijo) => ruta.startsWith(prefijo))
  );
}

/**
 * Devuelve la ruta interna a la que volver después de ingresar, o INICIO si
 * no es válida. Evita redirigir a otro sitio (por ejemplo "//sitio.com").
 */
export function rutaSiguiente(valor: unknown): string {
  if (
    typeof valor !== "string" ||
    !valor.startsWith("/") ||
    valor.startsWith("//") ||
    valor.startsWith("/\\") ||
    esRutaPublica(valor.split(/[?#]/)[0])
  )
    return INICIO;
  return valor;
}
