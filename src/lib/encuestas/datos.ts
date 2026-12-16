import { cookies } from "next/headers";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { listarBloques, type Bloque } from "@/lib/asignaciones/datos";
import { esCodigo, esUuid } from "@/lib/asignaciones/validacion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { nombreCookie } from "./validacion";
import type { Voto } from "./votos";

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
  respuesta: { id_respuesta: string }[];
}

/*
 * Las respuestas se cuentan pidiendo sus ids y no con respuesta(count): el
 * dueño solo tiene permiso sobre algunas columnas de respuesta (no puede leer
 * el token) y, así, PostgREST 17 toma "count" como una columna y la base
 * rechaza la consulta ("permission denied for table respuesta"). Una
 * encuesta tiene a lo más 300 respuestas.
 */
const COLUMNAS =
  "id_encuesta, nombre, codigo, abierta, creada_en, id_planilla, planilla(nombre), respuesta(id_respuesta)";

function aDetalle(fila: FilaEncuesta): DetalleEncuesta {
  return {
    id: fila.id_encuesta,
    nombre: fila.nombre,
    codigo: fila.codigo,
    abierta: fila.abierta,
    respuestas: fila.respuesta.length,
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

export interface BloquesEncuesta {
  bloques: Bloque[];
  bloqueados: string[];
  /** Votos de todas las respuestas, también en bloques bloqueados. */
  votos: Voto[];
}

/** Bloques, bloqueos y votos de una encuesta propia (RLS). */
export async function obtenerBloquesEncuesta(
  encuesta: DetalleEncuesta,
): Promise<BloquesEncuesta> {
  const supabase = await crearClienteServidor();
  const [bloques, bloqueos, votos] = await Promise.all([
    listarBloques(encuesta.idPlanilla),
    supabase
      .from("encuesta_bloqueo")
      .select("id_bloque")
      .eq("id_encuesta", encuesta.id),
    supabase
      .from("respuesta_bloque")
      .select("id_respuesta, id_bloque")
      .eq("id_encuesta", encuesta.id),
  ]);
  if (bloqueos.error || votos.error)
    throw new Error("No se pudieron cargar los bloques de la encuesta");
  return {
    bloques,
    bloqueados: bloqueos.data.map((b) => b.id_bloque as string),
    votos: votos.data.map((v) => ({
      idRespuesta: v.id_respuesta as string,
      idBloque: v.id_bloque as string,
    })),
  };
}

export interface EncuestaPublica {
  codigo: string;
  nombre: string;
  abierta: boolean;
  bloques: Bloque[];
  /** Bloques en que el ayudante no puede (B02): no se pueden marcar. */
  bloqueados: string[];
  /**
   * La respuesta de este navegador, si ya respondió. Incluye los votos en
   * bloques que después se bloquearon.
   */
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
  bloqueados: string[];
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
    bloqueados: fila.bloqueados,
    respuesta: fila.respuesta && {
      nombre: fila.respuesta.nombre,
      respondidaEn: fila.respuesta.respondida_en,
      bloques: fila.respuesta.bloques,
    },
  };
}

export interface MapaEncuesta {
  /** Respuestas en total. */
  total: number;
  /** Votos por bloque, sin los bloqueados. */
  conteos: Record<string, number>;
}

/**
 * Cantidades del mapa de calor para el alumno (B03): sin nombres. Null si el
 * código no existe.
 */
export async function obtenerMapaPublico(
  codigo: string,
): Promise<MapaEncuesta | null> {
  if (!esCodigo(codigo)) return null;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("mapa_encuesta", {
    p_codigo: codigo,
  });
  if (error) throw new Error("No se pudo cargar el mapa de la encuesta");
  return (data as MapaEncuesta | null) ?? null;
}
