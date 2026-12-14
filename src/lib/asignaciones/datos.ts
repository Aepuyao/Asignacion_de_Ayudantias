import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esUuid } from "./validacion";

/**
 * Lecturas de asignaciones. Todas pasan por RLS con la sesión del usuario, así
 * que cada uno solo ve lo que le corresponde según su rol.
 */

export type Rol = "encargado" | "participante";

export interface Persona {
  nombre: string;
  email: string;
}

export interface ResumenAsignacion {
  id: string;
  nombre: string;
  codigo: string;
  rol: Rol;
  encargado: Persona;
  /** Solo se conoce si el usuario es el encargado. */
  participantes: number | null;
  /** Fecha de la última generación, o null si no se ha generado. */
  generadaEn: string | null;
  /** Plazo para marcar disponibilidad, si el encargado lo fijó. */
  plazo: string | null;
}

export interface DetalleAsignacion extends ResumenAsignacion {
  idPlanilla: string;
  planilla: string;
  /** Si ya tiene horarios, la planilla no se puede cambiar. */
  tieneHorarios: boolean;
}

export interface Participante extends Persona {
  idSeleccion: string;
  cantAyudantias: number;
  /** Cuándo cambió su disponibilidad por última vez; null si no responde. */
  disponibilidadEn: string | null;
  /** Bloques distintos que marcó. */
  bloquesMarcados: number;
}

export interface Planilla {
  id: string;
  nombre: string;
  predefinida: boolean;
}

interface FilaAsignacion {
  id_asignacion: string;
  nombre: string;
  codigo: string;
  id_usuario: string;
  id_planilla: string;
  generada_en: string | null;
  plazo: string | null;
  usuario: Persona | null;
  planilla: { nombre: string } | null;
  seleccion: { count: number }[];
  horario: { count: number }[];
}

const COLUMNAS =
  "id_asignacion, nombre, codigo, id_usuario, id_planilla, generada_en, plazo, usuario!asignacion_id_usuario_fkey(nombre, email), planilla(nombre), seleccion(count), horario(count)";

function aResumen(fila: FilaAsignacion, idUsuario: string): DetalleAsignacion {
  const rol: Rol = fila.id_usuario === idUsuario ? "encargado" : "participante";
  return {
    id: fila.id_asignacion,
    nombre: fila.nombre,
    codigo: fila.codigo,
    rol,
    encargado: fila.usuario ?? { nombre: "", email: "" },
    participantes: rol === "encargado" ? (fila.seleccion[0]?.count ?? 0) : null,
    generadaEn: fila.generada_en,
    plazo: fila.plazo,
    idPlanilla: fila.id_planilla,
    planilla: fila.planilla?.nombre ?? "",
    tieneHorarios: (fila.horario[0]?.count ?? 0) > 0,
  };
}

export async function listarAsignaciones(): Promise<ResumenAsignacion[]> {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("asignacion")
    .select(COLUMNAS)
    .order("nombre")
    .overrideTypes<FilaAsignacion[], { merge: false }>();
  if (error) throw new Error("No se pudieron cargar las asignaciones");
  return data.map((fila) => aResumen(fila, usuario.id));
}

/** La asignación, o null si no existe o el usuario no puede verla. */
export async function obtenerAsignacion(
  id: string,
): Promise<DetalleAsignacion | null> {
  if (!esUuid(id)) return null;
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("asignacion")
    .select(COLUMNAS)
    .eq("id_asignacion", id)
    .maybeSingle()
    .overrideTypes<FilaAsignacion, { merge: false }>();
  if (error) throw new Error("No se pudo cargar la asignación");
  return data ? aResumen(data, usuario.id) : null;
}

/** Id de la asignación con ese código, si el usuario ya puede verla. */
export async function buscarPorCodigo(codigo: string): Promise<string | null> {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("asignacion")
    .select("id_asignacion")
    .eq("codigo", codigo)
    .maybeSingle();
  return data?.id_asignacion ?? null;
}

/** Participantes de una asignación. RLS solo los entrega al encargado. */
export async function listarParticipantes(
  idAsignacion: string,
): Promise<Participante[]> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("seleccion")
    .select(
      "id_seleccion, cant_ayudantias, disponibilidad_en, usuario(nombre, email), seleccion_horario(horario(id_bloque))",
    )
    .eq("id_asignacion", idAsignacion)
    .overrideTypes<
      {
        id_seleccion: string;
        cant_ayudantias: number;
        disponibilidad_en: string | null;
        usuario: Persona | null;
        seleccion_horario: { horario: { id_bloque: string } | null }[];
      }[],
      { merge: false }
    >();
  if (error) throw new Error("No se pudieron cargar los participantes");
  return data
    .map((s) => ({
      idSeleccion: s.id_seleccion,
      cantAyudantias: s.cant_ayudantias,
      disponibilidadEn: s.disponibilidad_en,
      bloquesMarcados: new Set(
        s.seleccion_horario.map((sh) => sh.horario?.id_bloque).filter(Boolean),
      ).size,
      nombre: s.usuario?.nombre ?? "",
      email: s.usuario?.email ?? "",
    }))
    .sort((a, b) =>
      (a.nombre || a.email).localeCompare(b.nombre || b.email, "es"),
    );
}

/** Planillas que el usuario puede elegir: las predefinidas y las suyas. */
export async function listarPlanillas(): Promise<Planilla[]> {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("planilla")
    .select("id_planilla, nombre, id_usuario")
    .or(`id_usuario.is.null,id_usuario.eq.${usuario.id}`)
    .order("nombre");
  if (error) throw new Error("No se pudieron cargar las planillas");
  return data
    .map((p) => ({
      id: p.id_planilla as string,
      nombre: p.nombre as string,
      predefinida: p.id_usuario === null,
    }))
    .sort((a, b) => Number(b.predefinida) - Number(a.predefinida));
}

export interface Bloque {
  id: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
  etiqueta: string | null;
}

/** Bloques de una planilla que el usuario puede ver. */
export async function listarBloques(idPlanilla: string): Promise<Bloque[]> {
  if (!esUuid(idPlanilla)) return [];
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("bloque")
    .select("id_bloque, dia, hora_inicio, hora_termino, etiqueta")
    .eq("id_planilla", idPlanilla)
    .order("dia")
    .order("hora_inicio");
  if (error) throw new Error("No se pudieron cargar los bloques");
  return data.map((b) => ({
    id: b.id_bloque as string,
    dia: b.dia as number,
    horaInicio: b.hora_inicio as string,
    horaTermino: b.hora_termino as string,
    etiqueta: b.etiqueta as string | null,
  }));
}
