"use server";

import { cookies } from "next/headers";
import { esCodigo, esUuid } from "@/lib/asignaciones/validacion";
import { fechaHora } from "@/lib/fechas";
import { crearClienteServidor } from "@/lib/supabase/server";
import {
  DURACION_COOKIE,
  errorNombreAlumno,
  nombreCookie,
  normalizarBloques,
  normalizarNombre,
} from "./validacion";

/*
 * Acciones del alumno (B01), que no tiene cuenta. El token de su respuesta
 * vive en una cookie httpOnly limitada a la página de la encuesta: el
 * navegador la envía sola y ningún script de la página la puede leer. La base
 * de datos valida el token, el nombre, los bloques y que la encuesta esté
 * abierta.
 */

export type ResultadoRespuesta =
  | { ok: true; respondidaEn: string }
  | { ok: false; error: string; campo?: "nombre" };

const ERRORES: [string, string][] = [
  ["Encuesta no encontrada", "Esta encuesta ya no existe."],
  [
    "La encuesta está cerrada",
    "La encuesta está cerrada: ya no recibe respuestas.",
  ],
  [
    "máximo de respuestas",
    "La encuesta alcanzó el máximo de respuestas. Avísale al ayudante.",
  ],
  [
    "Bloque no válido",
    "Algún bloque ya no es parte de la encuesta. Recarga la página.",
  ],
  [
    "Bloque bloqueado",
    "El ayudante bloqueó uno de los bloques que marcaste. Recarga la página para ver los bloques disponibles.",
  ],
];

function mensajeError(mensaje: string): string {
  return (
    ERRORES.find(([clave]) => mensaje.includes(clave))?.[1] ??
    "No pudimos guardar tu respuesta. Revisa tu conexión e inténtalo de nuevo."
  );
}

async function leerToken(codigo: string): Promise<string | null> {
  const token = (await cookies()).get(nombreCookie(codigo))?.value;
  return esUuid(token) ? token : null;
}

export async function guardarRespuesta(
  codigo: string,
  nombreEscrito: string,
  bloquesMarcados: string[],
): Promise<ResultadoRespuesta> {
  const nombre = normalizarNombre(nombreEscrito);
  const eNombre = errorNombreAlumno(nombre);
  if (eNombre) return { ok: false, error: eNombre, campo: "nombre" };
  const bloques = normalizarBloques(bloquesMarcados);
  if (!esCodigo(codigo) || !bloques)
    return { ok: false, error: "Respuesta no válida. Recarga la página." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("responder_encuesta", {
    p_codigo: codigo,
    p_token: await leerToken(codigo),
    p_nombre: nombre,
    p_bloques: bloques,
  });
  if (error || !esUuid(data))
    return { ok: false, error: mensajeError(error?.message ?? "") };

  (await cookies()).set(nombreCookie(codigo), data, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/encuesta/${codigo}`,
    maxAge: DURACION_COOKIE,
  });
  return { ok: true, respondidaEn: fechaHora(new Date().toISOString()) };
}

export async function borrarMiRespuesta(
  codigo: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!esCodigo(codigo)) return { ok: false, error: "Encuesta no válida." };
  const token = await leerToken(codigo);
  if (token) {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.rpc("borrar_respuesta_encuesta", {
      p_codigo: codigo,
      p_token: token,
    });
    if (error) return { ok: false, error: mensajeError(error.message) };
  }
  (await cookies()).delete({
    name: nombreCookie(codigo),
    path: `/encuesta/${codigo}`,
  });
  return { ok: true };
}
