import {
  asignarIncremental,
  avisosParaCompletar,
  bloquesQueAyudan,
  type Asignacion,
  type AvisoCompletar,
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
  /** Selecciones que marcaron al menos un bloque (con o sin horario). */
  registradas: string[];
  /** Horarios de los que el encargado sacó a cada persona. */
  excluidos: Map<string, string[]>;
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
  /**
   * Avisos del sistema que deben quedar vigentes (T24), para
   * sincronizar_avisos_sistema: vacío bajo el umbral o si no falta nada.
   */
  avisos: AvisoCompletar[];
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
  selecciones: {
    id: string;
    maximo: number;
    horarios: string[];
    registrada?: boolean;
    excluidos?: string[];
  }[];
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
    registradas: j.selecciones.filter((s) => s.registrada).map((s) => s.id),
    excluidos: new Map(
      j.selecciones
        .filter((s) => (s.excluidos ?? []).length > 0)
        .map((s) => [s.id, s.excluidos!]),
    ),
  };
}

/** Porcentaje de los cupos desde el que se avisa (T24). */
export const UMBRAL_AVISOS = 70;

/**
 * Si ya se registró buena parte de los ayudantes: la suma de los máximos de
 * quienes marcaron algo llega al 70% de los cupos totales. Lo mismo revisa
 * umbral_avisos_alcanzado en la base de datos.
 */
export function alcanzaUmbralAvisos(
  datos: Pick<EntradaEnLinea, "horarios" | "selecciones" | "registradas">,
): boolean {
  const cupos = datos.horarios.reduce(
    (t, h) => t + Math.max(0, Math.floor(h.cantAyudantes)),
    0,
  );
  const registradas = new Set(datos.registradas);
  const capacidad = datos.selecciones
    .filter((s) => registradas.has(s.id))
    .reduce((t, s) => t + Math.max(0, Math.floor(s.cantAyudantias)), 0);
  // En enteros, como en SQL.
  return cupos > 0 && capacidad * 100 >= cupos * UMBRAL_AVISOS;
}

/**
 * Vuelve a calcular la asignación a partir de la guardada (nadie pierde
 * ayudantías), los avisos del sistema (si `conAvisos`) y, si quien consulta
 * participa, su estado.
 */
export function calcularEnLinea(
  datos: EntradaEnLinea,
  conAvisos = true,
): CalculoEnLinea {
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

  const avisos =
    conAvisos && resultado.sinCubrir.length > 0 && alcanzaUmbralAvisos(datos)
      ? avisosParaCompletar(
          { horarios, selecciones, fijas, previas: resultado.asignaciones },
          datos.excluidos,
        )
      : [];

  const mia = selecciones.find((s) => s.id === miSeleccion);
  if (!mia)
    return { asignaciones: resultado.asignaciones, avisos, estado: null };

  const asignables =
    resultado.asignaciones.filter((a) => a.idSeleccion === mia.id).length +
    fijas.filter((f) => f.idSeleccion === mia.id).length;
  const maximo = mia.cantAyudantias;
  return {
    asignaciones: resultado.asignaciones,
    avisos,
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
