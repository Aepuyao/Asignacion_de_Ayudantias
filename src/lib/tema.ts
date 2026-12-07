/**
 * Tema claro u oscuro. Sin preferencia guardada se sigue al sistema. La clase
 * "dark" en <html> activa las variables de color del tema oscuro.
 */
export type Tema = "claro" | "oscuro";

export const CLAVE_TEMA = "tema";

/** Se ejecuta en <head> antes de pintar, para no mostrar el tema equivocado. */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE_TEMA}");var d=t?t==="oscuro":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export function temaGuardado(): Tema | null {
  try {
    const t = localStorage.getItem(CLAVE_TEMA);
    return t === "claro" || t === "oscuro" ? t : null;
  } catch {
    return null;
  }
}

export function temaDelSistema(): Tema {
  return matchMedia("(prefers-color-scheme: dark)").matches
    ? "oscuro"
    : "claro";
}

export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle("dark", tema === "oscuro");
}

export function guardarTema(tema: Tema): void {
  try {
    localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    // Sin localStorage el tema dura hasta recargar.
  }
  aplicarTema(tema);
}
