import { cookies } from "next/headers";
import { obtenerUsuario } from "@/lib/auth/usuario";
import type { Bloque } from "@/lib/asignaciones/datos";
import { esCodigo, esUuid } from "@/lib/asignaciones/validacion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { nombreCookie } from "./validacion";

/**
 * Lecturas de encuestas (B01). Las del dueño pasan por RLS con su sesión; la
 * del alumno usa la función ver_encuesta, que solo entrega su propia
 * respuesta.
 */

export interface ResumenEncuesta {
  id: string;
  nombre: string;
  codigo: string;
  abierta: boolean;
  respuestas: number;
}

export interface DetalleEncuesta extends ResumenEncuesta {
  idPlanilla: string;
  planilla: string;
  creadaEn: string;
}

export interface RespuestaAlumno {
  id: string;
  nombre: string;
  respondidaEn: string;
  /** Bloques que marcó. */
  bloques: number;
}

interface FilaEncuesta {
  id_encuesta: string;
  nombre: string;
  codigo: string;
  abierta: boolean;
  creada_en: string;
  id_planilla: string;
  planilla: { nombre: string } | null;
  respuesta: { count: number }[];
}

const COLUMNAS =
  "id_encuesta, nombre, codigo, abierta, creada_en, id_planilla, planilla(nombre), respuesta(count)";

function aDetalle(fila: FilaEncuesta): DetalleEncuesta {
  return {
    id: fila.id_encuesta,
    nombre: fila.nombre,
    codigo: fila.codigo,
    abierta: fila.abierta,
    respuestas: fila.respuesta[0]?.count ?? 0,
    idPlanilla: fila.id_planilla,
    planilla: fila.planilla?.nombre ?? "",
    creadaEn: fila.creada_en,
  };
}

/** Encuestas del usuario (RLS solo entrega las propias). */
export async function listarEncuestas(): Promise<ResumenEncuesta[]> {
  await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("encuesta")
    .select(COLUMNAS)
    .order("creada_en", { ascending: false })
    .overrideTypes<FilaEncuesta[], { merge: false }>();
  if (error) throw new Error("No se pudieron cargar las encuestas");
  return data.map(aDetalle);
}

/** La encuesta, o null si no existe o no es del usuario. */
export async function obtenerEncuesta(
  id: string,
): Promise<DetalleEncuesta | null> {
  if (!esUuid(id)) return null;
  await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("encuesta")
    .select(COLUMNAS)
    .eq("id_encuesta", id)
    .maybeSingle()
    .overrideTypes<FilaEncuesta, { merge: false }>();
  if (error) throw new Error("No se pudo cargar la encuesta");
  return data ? aDetalle(data) : null;
}

/** Respuestas de una encuesta, la más reciente primero. */
export async function listarRespuestas(
  idEncuesta: string,
): Promise<RespuestaAlumno[]> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("respuesta")
    .select("id_respuesta, nombre, respondida_en, respuesta_bloque(count)")
    .eq("id_encuesta", idEncuesta)
    .order("respondida_en", { ascending: false })
    .overrideTypes<
      {
        id_respuesta: string;
        nombre: string;
        respondida_en: string;
        respuesta_bloque: { count: number }[];
      }[],
      { merge: false }
    >();
  if (error) throw new Error("No se pudieron cargar las respuestas");
  return data.map((r) => ({
    id: r.id_respuesta,
    nombre: r.nombre,
    respondidaEn: r.respondida_en,
    bloques: r.respuesta_bloque[0]?.count ?? 0,
  }));
}

export interface EncuestaPublica {
  codigo: string;
  nombre: string;
  abierta: boolean;
  bloques: Bloque[];
  /** La respuesta de este navegador, si ya respondió. */
  respuesta: {
    nombre: string;
    respondidaEn: string;
    bloques: string[];
  } | null;
}

interface FilaPublica {
  nombre: string;
  abierta: boolean;
  bloques: {
    id: string;
    dia: number;
    hora_inicio: string;
    hora_termino: string;
    etiqueta: string | null;
  }[];
  respuesta: {
    nombre: string;
    respondida_en: string;
    bloques: string[];
  } | null;
}

/**
 * Encuesta vista por un alumno, con o sin sesión. Null si el código no es
 * válido o no existe.
 */
export async function obtenerEncuestaPublica(
  codigo: string,
): Promise<EncuestaPublica | null> {
  if (!esCodigo(codigo)) return null;
  const token = (await cookies()).get(nombreCookie(codigo))?.value;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("ver_encuesta", {
    p_codigo: codigo,
    p_token: esUuid(token) ? token : null,
  });
  if (error) throw new Error("No se pudo cargar la encuesta");
  const fila = data as FilaPublica | null;
  if (!fila) return null;
  return {
    codigo,
    nombre: fila.nombre,
    abierta: fila.abierta,
    bloques: fila.bloques.map((b) => ({
      id: b.id,
      dia: b.dia,
      horaInicio: b.hora_inicio,
      horaTermino: b.hora_termino,
      etiqueta: b.etiqueta,
    })),
    respuesta: fila.respuesta && {
      nombre: fila.respuesta.nombre,
      respondidaEn: fila.respuesta.respondida_en,
      bloques: fila.respuesta.bloques,
    },
  };
}
