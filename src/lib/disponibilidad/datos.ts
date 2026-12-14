import type { EstadoPostulante } from "@/lib/asignacion/en-linea";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";
import { consultarEnLinea } from "./en-linea";

export interface ResumenBloque {
  cupos: number;
  /** Personas que marcaron el bloque, incluido el usuario actual. */
  postulantes: number;
}

/** Pedido de marcar más bloques, del encargado (T20) o del sistema (T24). */
export interface AvisoPostulante {
  id: string;
  /** Bloques que se piden revisar. */
  bloques: string[];
  creadoEn: string;
  leido: boolean;
  origen: "encargado" | "sistema";
}

export interface MiDisponibilidad {
  /** Bloques que el participante marcó, con o sin horarios. */
  marcados: string[];
  /** Cupos y postulantes por bloque (los bloques sin horarios no aparecen). */
  resumenPorBloque: Record<string, ResumenBloque>;
  /** Bloques en que el participante quedó elegido tras la generación. */
  elegidos: string[];
  /** Máximo de ayudantías que puede recibir (lo define el encargado). */
  cantAyudantias: number;
  /** Si el encargado ya generó la asignación. */
  generada: boolean;
  /** Plazo para marcar disponibilidad, si el encargado lo fijó. */
  plazo: string | null;
  /** Avisos del encargado y del sistema, del más nuevo al más antiguo. */
  avisos: AvisoPostulante[];
  /** Cuántas ayudantías se le pueden asignar y qué bloques le convienen. */
  estado: EstadoPostulante | null;
}

/** Disponibilidad del usuario actual como participante de la asignación. */
export async function obtenerMiDisponibilidad(
  idAsignacion: string,
): Promise<MiDisponibilidad> {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const [horarios, resumen, seleccion, asignacion, avisos, estado] =
    await Promise.all([
      supabase
        .from("horario")
        .select("id_horario, id_bloque")
        .eq("id_asignacion", idAsignacion),
      supabase.rpc("resumen_bloques", { p_asignacion: idAsignacion }),
      supabase
        .from("seleccion")
        .select(
          "cant_ayudantias, seleccion_bloque(id_bloque), resultado(id_horario)",
        )
        .eq("id_asignacion", idAsignacion)
        .eq("id_usuario", usuario.id)
        .maybeSingle()
        .overrideTypes<
          {
            cant_ayudantias: number;
            seleccion_bloque: { id_bloque: string }[];
            resultado: { id_horario: string }[];
          },
          { merge: false }
        >(),
      supabase
        .from("asignacion")
        .select("generada_en, plazo")
        .eq("id_asignacion", idAsignacion)
        .single(),
      // RLS deja ver solo los avisos propios.
      supabase
        .from("aviso")
        .select("id_aviso, bloques, creado_en, leido_en, origen")
        .eq("id_asignacion", idAsignacion)
        .order("creado_en", { ascending: false }),
      consultarEnLinea(idAsignacion),
    ]);
  if (
    horarios.error ||
    resumen.error ||
    seleccion.error ||
    asignacion.error ||
    avisos.error
  )
    throw new Error("No se pudo cargar tu disponibilidad");

  const bloqueDe = new Map(
    horarios.data.map((h) => [h.id_horario as string, h.id_bloque as string]),
  );
  const resumenPorBloque: Record<string, ResumenBloque> = {};
  for (const r of resumen.data as {
    id_bloque: string;
    cupos: number;
    postulantes: number;
  }[])
    resumenPorBloque[r.id_bloque] = {
      cupos: r.cupos,
      postulantes: r.postulantes,
    };

  const generada = asignacion.data.generada_en !== null;
  return {
    marcados: (seleccion.data?.seleccion_bloque ?? []).map((b) => b.id_bloque),
    resumenPorBloque,
    // Mientras el encargado no genera, la asignación es tentativa: no se
    // muestran horarios.
    elegidos: !generada
      ? []
      : [
          ...new Set(
            (seleccion.data?.resultado ?? []).flatMap(
              (r) => bloqueDe.get(r.id_horario) ?? [],
            ),
          ),
        ],
    cantAyudantias: seleccion.data?.cant_ayudantias ?? 1,
    generada,
    plazo: asignacion.data.plazo as string | null,
    avisos: avisos.data.map((a) => ({
      id: a.id_aviso as string,
      bloques: a.bloques as string[],
      creadoEn: a.creado_en as string,
      leido: a.leido_en !== null,
      origen: a.origen === "sistema" ? "sistema" : "encargado",
    })),
    estado,
  };
}
