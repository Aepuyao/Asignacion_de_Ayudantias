import type { BloquePropuesto } from "@/lib/asignacion/algoritmo";
import { armarReporte, type Reporte } from "@/lib/asignacion/reporte";
import { leer } from "@/lib/disponibilidad/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

/**
 * Reporte para completar la asignación (T23). Solo para el encargado: lee
 * las marcas en bloques sin horario y las quitas manuales.
 */
export async function obtenerReporte(idAsignacion: string): Promise<Reporte> {
  const supabase = await crearClienteServidor();
  const [datos, marcas, exclusiones] = await Promise.all([
    leer(supabase, idAsignacion),
    supabase
      .from("seleccion_bloque")
      .select("id_seleccion, bloque(id_bloque, dia, hora_inicio, hora_termino)")
      .eq("id_asignacion", idAsignacion)
      .overrideTypes<
        {
          id_seleccion: string;
          bloque: {
            id_bloque: string;
            dia: number;
            hora_inicio: string;
            hora_termino: string;
          };
        }[],
        { merge: false }
      >(),
    supabase
      .from("exclusion")
      .select("id_seleccion, id_horario")
      .eq("id_asignacion", idAsignacion),
  ]);
  if (marcas.error || exclusiones.error)
    throw new Error("No se pudo cargar el reporte de la asignación");

  // Bloques que marcaron postulantes y en que no hay ningún horario.
  const conHorario = new Set(datos.horarios.map((h) => h.idBloque));
  const propuestos = new Map<string, BloquePropuesto>();
  for (const { id_seleccion, bloque: b } of marcas.data) {
    if (conHorario.has(b.id_bloque)) continue;
    const p = propuestos.get(b.id_bloque) ?? {
      idBloque: b.id_bloque,
      dia: b.dia,
      horaInicio: b.hora_inicio,
      horaTermino: b.hora_termino,
      selecciones: [] as string[],
    };
    (p.selecciones as string[]).push(id_seleccion);
    propuestos.set(b.id_bloque, p);
  }

  return armarReporte(datos, {
    bloquesPropuestos: [...propuestos.values()],
    exclusiones: new Set(
      exclusiones.data.map((e) => `${e.id_seleccion}|${e.id_horario}`),
    ),
  });
}
