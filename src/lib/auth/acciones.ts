"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { configSupabase } from "@/lib/supabase/config";
import { crearClienteServidor } from "@/lib/supabase/server";
import { origen } from "@/lib/origen";
import { INICIO, rutaSiguiente } from "@/lib/rutas";
import {
  leerIngreso,
  leerNuevaContrasena,
  leerRecuperacion,
  leerRegistro,
  mensajeErrorAuth,
  type DatosIngreso,
  type DatosNuevaContrasena,
  type DatosRegistro,
  type Errores,
} from "./validacion";

export interface EstadoFormulario<T> {
  /** Lo que escribió el usuario, para no perderlo si hay error. */
  valores?: Partial<T>;
  errores?: Errores<T>;
  /** Error general, no asociado a un campo. */
  mensaje?: string;
  /** Registro hecho; falta confirmar el correo. */
  confirmarEmail?: string;
  /** Correo al que se envió el enlace para recuperar la contraseña. */
  recuperacionEnviada?: string;
}

export async function iniciarSesion(
  _anterior: EstadoFormulario<DatosIngreso>,
  formulario: FormData,
): Promise<EstadoFormulario<DatosIngreso>> {
  const { datos, errores } = leerIngreso(formulario);
  const valores = { email: datos.email };
  if (Object.keys(errores).length > 0) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: datos.email,
    password: datos.contrasena,
  });
  if (error) return { valores, mensaje: mensajeErrorAuth(error.code) };

  redirect(rutaSiguiente(formulario.get("siguiente")));
}

export async function registrarse(
  _anterior: EstadoFormulario<DatosRegistro>,
  formulario: FormData,
): Promise<EstadoFormulario<DatosRegistro>> {
  const { datos, errores } = leerRegistro(formulario);
  const valores = { nombre: datos.nombre, email: datos.email };
  if (Object.keys(errores).length > 0) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signUp({
    email: datos.email,
    password: datos.contrasena,
    options: {
      // El trigger crear_usuario copia el nombre a public.usuario.
      data: { nombre: datos.nombre },
      emailRedirectTo: `${await origen()}/auth/confirmar`,
    },
  });
  if (error) return { valores, mensaje: mensajeErrorAuth(error.code) };

  // Con confirmación de correo activa, Supabase no avisa que el correo ya
  // existe: devuelve un usuario sin identidades.
  if (data.user && data.user.identities?.length === 0)
    return { valores, mensaje: mensajeErrorAuth("user_already_exists") };

  if (!data.session) return { confirmarEmail: datos.email };

  redirect(rutaSiguiente(formulario.get("siguiente")));
}

/**
 * Envía el enlace para definir una contraseña nueva. La respuesta es la misma
 * exista o no la cuenta, para no revelar qué correos están registrados.
 */
export async function pedirRecuperacion(
  _anterior: EstadoFormulario<{ email: string }>,
  formulario: FormData,
): Promise<EstadoFormulario<{ email: string }>> {
  const { email, error: errorEmail } = leerRecuperacion(formulario);
  const valores = { email };
  if (errorEmail) return { valores, errores: { email: errorEmail } };

  // Flujo implícito: el enlace trae la sesión en el fragmento de la URL y sirve
  // en cualquier dispositivo. Con PKCE solo serviría en este navegador, y en el
  // plan gratuito no se puede cambiar la plantilla del correo para evitarlo.
  const { url, clave } = configSupabase();
  const supabase = createClient(url, clave, {
    auth: { flowType: "implicit", persistSession: false },
  });
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origen()}/auth/recuperar`,
  });
  if (error) return { valores, mensaje: mensajeErrorAuth(error.code) };

  return { recuperacionEnviada: email };
}

/** Guarda la contraseña nueva del usuario que abrió el enlace de recuperación. */
export async function cambiarContrasena(
  _anterior: EstadoFormulario<DatosNuevaContrasena>,
  formulario: FormData,
): Promise<EstadoFormulario<DatosNuevaContrasena>> {
  const { datos, errores } = leerNuevaContrasena(formulario);
  if (Object.keys(errores).length > 0) return { errores };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.updateUser({
    password: datos.contrasena,
  });
  if (error) {
    // Sin sesión (el enlace venció) Supabase no entrega código.
    const codigo =
      error.code ??
      (error.name === "AuthSessionMissingError"
        ? "session_not_found"
        : undefined);
    return { mensaje: mensajeErrorAuth(codigo) };
  }

  redirect(INICIO);
}

export async function cerrarSesion(): Promise<void> {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/ingreso");
}
