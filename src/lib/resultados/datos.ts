import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";

export type Origen = "automatica" | "manual";

export interface AsignadoHorario {
  idSeleccion: string;
  nombre: string;
  email: string;
  origen: Origen;
}

export interface HorarioResultado {
  id: string;
  idBloque: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
  /** Etiqueta del bloque ("9-10"). */
  bloque: string | null;
  /** Etiqueta del horario ("Paralelo 1"). */
  etiqueta: string | null;
  cupos: number;
  asignados: AsignadoHorario[];
}

export interface CargaAyudante {
  idSeleccion: string;
  nombre: string;
  email: string;
  asignados: number;
  maximo: number;
  /** Horarios que marcó como disponibles. */
  disponibles: string[];
}

export interface Resultados {
  horarios: HorarioResultado[];
  /** Carga de cada participante (solo completa para el encargado). */
  carga: CargaAyudante[];
  /** Quitas manuales ("idSeleccion|idHorario"); solo las ve el encargado. */
  exclusiones: string[];
}

interface FilaHorario {
  id_horario: string;
  etiqueta: string | null;
  cant_ayudantes: number;
  bloque: {
    id_bloque: string;
    dia: number;
    hora_inicio: string;
    hora_termino: string;
    etiqueta: string | null;
  };
}

interface FilaSeleccion {
  id_seleccion: string;
  id_usuario: string;
  cant_ayudantias: number;
  usuario: { nombre: string; email: string } | null;
  seleccion_horario: { id_horario: string }[];
}

/**
 * Horarios con quiénes quedaron en cada uno. El encargado ve a todos; un
 * participante, por RLS, solo ve su propia selección y nombre.
 */
export async function listarResultados(
  idAsignacion: string,
): Promise<Resultados> {
  const supabase = await crearClienteServidor();
  const [horarios, resultados, selecciones, exclusiones] = await Promise.all([
    supabase
      .from("horario")
      .select(
        "id_horario, etiqueta, cant_ayudantes, bloque(id_bloque, dia, hora_inicio, hora_termino, etiqueta)",
      )
      .eq("id_asignacion", idAsignacion)
      .overrideTypes<FilaHorario[], { merge: false }>(),
    supabase
      .from("resultado")
      .select("id_horario, id_seleccion, origen")
      .eq("id_asignacion", idAsignacion),
    supabase
      .from("seleccion")
      .select(
        "id_seleccion, id_usuario, cant_ayudantias, usuario(nombre, email), seleccion_horario(id_horario)",
      )
      .eq("id_asignacion", idAsignacion)
      .overrideTypes<FilaSeleccion[], { merge: false }>(),
    supabase
      .from("exclusion")
      .select("id_seleccion, id_horario")
      .eq("id_asignacion", idAsignacion),
  ]);
  if (
    horarios.error ||
    resultados.error ||
    selecciones.error ||
    exclusiones.error
  )
    throw new Error("No se pudieron cargar los resultados");

  const persona = new Map(selecciones.data.map((s) => [s.id_seleccion, s]));
  const porHorario = new Map<string, AsignadoHorario[]>();
  const cuenta = new Map<string, number>();
  for (const r of resultados.data) {
    const idSeleccion = r.id_seleccion as string;
    const s = persona.get(idSeleccion);
    const lista = porHorario.get(r.id_horario as string) ?? [];
    lista.push({
      idSeleccion,
      nombre: s?.usuario?.nombre ?? "",
      email: s?.usuario?.email ?? "",
      origen: r.origen as Origen,
    });
    porHorario.set(r.id_horario as string, lista);
    cuenta.set(idSeleccion, (cuenta.get(idSeleccion) ?? 0) + 1);
  }

  const nombre = (x: { nombre: string; email: string }) => x.nombre || x.email;
  return {
    horarios: horarios.data
      .map((h) => ({
        id: h.id_horario,
        idBloque: h.bloque.id_bloque,
        dia: h.bloque.dia,
        horaInicio: h.bloque.hora_inicio,
        horaTermino: h.bloque.hora_termino,
        bloque: h.bloque.etiqueta,
        etiqueta: h.etiqueta,
        cupos: h.cant_ayudantes,
        asignados: (porHorario.get(h.id_horario) ?? []).sort((a, b) =>
          nombre(a).localeCompare(nombre(b), "es"),
        ),
      }))
      .sort(
        (a, b) =>
          a.dia - b.dia ||
          a.horaInicio.localeCompare(b.horaInicio) ||
          (a.etiqueta ?? "").localeCompare(b.etiqueta ?? "", "es", {
            numeric: true,
          }),
      ),
    carga: selecciones.data
      .map((s) => ({
        idSeleccion: s.id_seleccion,
        nombre: s.usuario?.nombre ?? "",
        email: s.usuario?.email ?? "",
        asignados: cuenta.get(s.id_seleccion) ?? 0,
        maximo: s.cant_ayudantias,
        disponibles: s.seleccion_horario.map((sh) => sh.id_horario),
      }))
      .sort((a, b) => nombre(a).localeCompare(nombre(b), "es")),
    exclusiones: exclusiones.data.map(
      (e) => `${e.id_seleccion}|${e.id_horario}`,
    ),
  };
}

/** Horarios que le tocaron al usuario actual como participante. */
export async function listarMisAyudantias(
  idAsignacion: string,
): Promise<HorarioResultado[]> {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  const { data: mia } = await supabase
    .from("seleccion")
    .select("id_seleccion")
    .eq("id_asignacion", idAsignacion)
    .eq("id_usuario", usuario.id)
    .maybeSingle();
  if (!mia) return [];
  const { horarios } = await listarResultados(idAsignacion);
  return horarios.filter((h) =>
    h.asignados.some((a) => a.idSeleccion === mia.id_seleccion),
  );
}
