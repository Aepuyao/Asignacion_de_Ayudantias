import {
  listarBloques,
  type Bloque,
  type DetalleAsignacion,
  type Persona,
} from "@/lib/asignaciones/datos";
import { esUuid } from "@/lib/asignaciones/validacion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { armarDetalle, type ResumenDetalle } from "./detalle";

/**
 * Detalle de un postulante para el encargado (B07). Todo pasa por RLS con
 * la sesión del usuario: solo el encargado de la asignación lee la selección,
 * la disponibilidad y los resultados de los demás.
 */

export interface DetallePostulante extends Persona, ResumenDetalle {
  idSeleccion: string;
  cantAyudantias: number;
  /** Cuándo cambió su disponibilidad por última vez; null si no responde. */
  disponibilidadEn: string | null;
  /** Todos los bloques de la planilla, para dibujar la grilla. */
  bloquesPlanilla: Bloque[];
}

/** Null si la selección no es de esta asignación o el usuario no la ve. */
export async function obtenerDetallePostulante(
  asignacion: DetalleAsignacion,
  idSeleccion: string,
): Promise<DetallePostulante | null> {
  if (!esUuid(idSeleccion)) return null;
  const supabase = await crearClienteServidor();

  const { data: seleccion, error } = await supabase
    .from("seleccion")
    .select(
      "id_seleccion, cant_ayudantias, disponibilidad_en, usuario(nombre, email)",
    )
    .eq("id_seleccion", idSeleccion)
    .eq("id_asignacion", asignacion.id)
    .maybeSingle()
    .overrideTypes<
      {
        id_seleccion: string;
        cant_ayudantias: number;
        disponibilidad_en: string | null;
        usuario: Persona | null;
      },
      { merge: false }
    >();
  if (error) throw new Error("No se pudo cargar el postulante");
  if (!seleccion) return null;

  const [bloques, marcas, horarios, resultados] = await Promise.all([
    listarBloques(asignacion.idPlanilla),
    supabase
      .from("seleccion_bloque")
      .select("id_bloque")
      .eq("id_seleccion", idSeleccion),
    supabase
      .from("horario")
      .select("id_horario, id_bloque, etiqueta")
      .eq("id_asignacion", asignacion.id),
    supabase
      .from("resultado")
      .select("id_horario, origen")
      .eq("id_seleccion", idSeleccion),
  ]);
  if (marcas.error || horarios.error || resultados.error)
    throw new Error("No se pudo cargar la disponibilidad del postulante");

  const detalle = armarDetalle(
    bloques,
    new Set(marcas.data.map((m) => m.id_bloque as string)),
    horarios.data.map((h) => ({
      id: h.id_horario as string,
      idBloque: h.id_bloque as string,
      etiqueta: h.etiqueta as string | null,
    })),
    resultados.data.map((r) => ({
      idHorario: r.id_horario as string,
      manual: r.origen === "manual",
    })),
  );

  return {
    idSeleccion: seleccion.id_seleccion,
    cantAyudantias: seleccion.cant_ayudantias,
    disponibilidadEn: seleccion.disponibilidad_en,
    nombre: seleccion.usuario?.nombre ?? "",
    email: seleccion.usuario?.email ?? "",
    bloquesPlanilla: bloques,
    ...detalle,
  };
}
