export const LARGO_MINIMO_CONTRASENA = 8;

export interface DatosIngreso {
  email: string;
  contrasena: string;
}

export interface DatosRegistro extends DatosIngreso {
  nombre: string;
}

export type Errores<T> = Partial<Record<keyof T, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function texto(formulario: FormData, campo: string): string {
  const valor = formulario.get(campo);
  return typeof valor === "string" ? valor : "";
}

export function leerIngreso(formulario: FormData): {
  datos: DatosIngreso;
  errores: Errores<DatosIngreso>;
} {
  const datos = {
    email: texto(formulario, "email").trim().toLowerCase(),
    contrasena: texto(formulario, "contrasena"),
  };
  const errores: Errores<DatosIngreso> = {};
  if (!EMAIL.test(datos.email)) errores.email = "Escribe un correo válido.";
  if (!datos.contrasena) errores.contrasena = "Escribe tu contraseña.";
  return { datos, errores };
}

export function leerRegistro(formulario: FormData): {
  datos: DatosRegistro;
  errores: Errores<DatosRegistro>;
} {
  const datos = {
    nombre: texto(formulario, "nombre").trim().replace(/\s+/g, " "),
    email: texto(formulario, "email").trim().toLowerCase(),
    contrasena: texto(formulario, "contrasena"),
  };
  const errores: Errores<DatosRegistro> = {};
  if (!datos.nombre) errores.nombre = "Escribe tu nombre.";
  else if (datos.nombre.length > 100)
    errores.nombre = "El nombre puede tener hasta 100 caracteres.";
  if (!EMAIL.test(datos.email)) errores.email = "Escribe un correo válido.";
  if (datos.contrasena.length < LARGO_MINIMO_CONTRASENA)
    errores.contrasena = `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  return { datos, errores };
}

/** Traduce los códigos de error de Supabase Auth a mensajes para el usuario. */
export function mensajeErrorAuth(codigo: string | undefined): string {
  switch (codigo) {
    case "invalid_credentials":
      return "El correo o la contraseña no son correctos.";
    case "email_not_confirmed":
      return "Confirma tu correo antes de ingresar. Revisa tu bandeja de entrada.";
    case "user_already_exists":
    case "email_exists":
      return "Ya existe una cuenta con ese correo.";
    case "weak_password":
      return "La contraseña es muy débil. Usa una más larga o con más variedad.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.";
    case "signup_disabled":
      return "El registro de cuentas está desactivado.";
    default:
      return "No pudimos completar la operación. Inténtalo de nuevo.";
  }
}
