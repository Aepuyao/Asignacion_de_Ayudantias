import {
  asignarIncremental,
  bloquesQueAyudan,
  type Asignacion,
  type HorarioEntrada,
  type SeleccionEntrada,
} from "./algoritmo";

/** Datos de la asignación en línea, como los entrega entrada_en_linea. */
export interface EntradaEnLinea {
  /** Versión de los resultados; guardar_en_linea la exige sin cambios. */
  version: number;
  /** Selección de quien consulta (null si es el encargado). */
  miSeleccion: string | null;
  /** Horarios de los que el encargado sacó a quien consulta. */
  misExcluidos: string[];
  horarios: HorarioEntrada[];
  selecciones: SeleccionEntrada[];
  /** Resultados manuales. */
  fijas: Asignacion[];
  /** Resultados automáticos guardados. */
  previas: Asignacion[];
}

/** Lo que ve el postulante mientras marca su disponibilidad. */
export interface EstadoPostulante {
  /** Ayudantías que se le pueden asignar hoy (automáticas y manuales). */
  asignables: number;
  /** Máximo de ayudantías que puede recibir. */
  maximo: number;
  /** Bloques que le darían una ayudantía más si los marca. */
  bloquesQueAyudan: string[];
  /** Bloques con horarios a los que todavía les faltan ayudantes. */
  bloquesConFalta: string[];
}

export interface CalculoEnLinea {
  /** Asignación automática completa, para guardar_en_linea. */
  asignaciones: Asignacion[];
  /** Estado de quien consulta, o null si no es participante. */
  estado: EstadoPostulante | null;
}

interface Par {
  s: string;
  h: string;
}

interface Json {
  version: number | string;
  mi_seleccion: string | null;
  mis_excluidos: string[];
  horarios: {
    id: string;
    id_bloque: string;
    dia: number;
    hora_inicio: string;
    hora_termino: string;
    cupos: number;
  }[];
  selecciones: { id: string; maximo: number; horarios: string[] }[];
  fijas: Par[];
  previas: Par[];
}

const asignacion = (p: Par): Asignacion => ({
  idSeleccion: p.s,
  idHorario: p.h,
});

/** Convierte el resultado de entrada_en_linea. */
export function leerEntradaEnLinea(datos: unknown): EntradaEnLinea {
  const j = datos as Json | null;
  if (!j || !Array.isArray(j.horarios) || !Array.isArray(j.selecciones))
    throw new Error("Datos de la asignación no válidos");
  return {
    version: Number(j.version),
    miSeleccion: j.mi_seleccion ?? null,
    misExcluidos: j.mis_excluidos ?? [],
    horarios: j.horarios.map((h) => ({
      id: h.id,
      idBloque: h.id_bloque,
      dia: h.dia,
      horaInicio: h.hora_inicio,
      horaTermino: h.hora_termino,
      cantAyudantes: h.cupos,
    })),
    selecciones: j.selecciones.map((s) => ({
      id: s.id,
      cantAyudantias: s.maximo,
      horarios: s.horarios,
    })),
    fijas: (j.fijas ?? []).map(asignacion),
    previas: (j.previas ?? []).map(asignacion),
  };
}

/**
 * Vuelve a calcular la asignación a partir de la guardada (nadie pierde
 * ayudantías) y, si quien consulta participa, su estado.
 */
export function calcularEnLinea(datos: EntradaEnLinea): CalculoEnLinea {
  const { horarios, selecciones, fijas, previas, miSeleccion } = datos;
  const resultado = asignarIncremental({
    horarios,
    selecciones,
    fijas,
    previas,
  });

  const bloqueDe = new Map(horarios.map((h) => [h.id, h.idBloque ?? h.id]));
  const bloquesConFalta = [
    ...new Set(resultado.sinCubrir.map((f) => bloqueDe.get(f.idHorario)!)),
  ];

  const mia = selecciones.find((s) => s.id === miSeleccion);
  if (!mia) return { asignaciones: resultado.asignaciones, estado: null };

  const asignables =
    resultado.asignaciones.filter((a) => a.idSeleccion === mia.id).length +
    fijas.filter((f) => f.idSeleccion === mia.id).length;
  const maximo = mia.cantAyudantias;
  return {
    asignaciones: resultado.asignaciones,
    estado: {
      asignables: Math.min(asignables, maximo),
      maximo,
      bloquesQueAyudan:
        asignables < maximo
          ? bloquesQueAyudan(
              {
                horarios,
                selecciones,
                fijas,
                previas: resultado.asignaciones,
              },
              mia.id,
              datos.misExcluidos,
            )
          : [],
      bloquesConFalta,
    },
  };
}
