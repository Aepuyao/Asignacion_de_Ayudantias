"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { rutaSiguiente } from "@/lib/rutas";
import {
  leerIngreso,
  leerRegistro,
  mensajeErrorAuth,
  type DatosIngreso,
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

export async function cerrarSesion(): Promise<void> {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/ingreso");
}

async function origen(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocolo =
    h.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}
