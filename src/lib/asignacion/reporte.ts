import { asignarIncremental, type BloquePropuesto } from "./algoritmo";
import type { EntradaEnLinea } from "./en-linea";
import { planesCompletos, type PlanCompleto } from "./planes";

/** Por qué un horario quedó sin cubrir. */
export interface Diagnostico {
  idHorario: string;
  cupos: number;
  faltan: number;
  /** Personas que marcaron el horario (sin contar quitas manuales). */
  marcaron: number;
  /** De ellas, las que ya están en este horario. */
  aqui: number;
}

/** Persona que recibe menos ayudantías que su máximo. */
export interface AyudanteIncompleto {
  idSeleccion: string;
  recibidas: number;
  maximo: number;
  /** Si marcó al menos un bloque de disponibilidad. */
  registrada: boolean;
}

export interface Reporte {
  cuposCubiertos: number;
  cuposTotales: number;
  /** Sección 1: un diagnóstico por horario sin cubrir, en orden de entrada. */
  sinCubrir: Diagnostico[];
  /** Sección 1: primero quienes no tienen ninguna ayudantía. */
  incompletos: AyudanteIncompleto[];
  /** Sección 2: planes con horarios del encargado. */
  predefinidos: PlanCompleto[];
  /** Sección 3: planes con bloques propuestos y planes mixtos. */
  propuestos: PlanCompleto[];
  mixtos: PlanCompleto[];
  /** Avisos del sistema vigentes (T24). */
  avisosVigentes: number;
}

export interface OpcionesReporte {
  bloquesPropuestos?: readonly BloquePropuesto[];
  /** Planes por tipo. Por defecto, 3. */
  cantidad?: number;
  avisosVigentes?: number;
}

/**
 * Reporte para el encargado (T26): cobertura, diagnóstico de los horarios
 * sin cubrir y de los ayudantes con menos de su máximo, y planes completos
 * (T25) de los tres tipos. Si la asignación está completa, no trae planes.
 */
export function armarReporte(
  datos: EntradaEnLinea,
  opciones: OpcionesReporte = {},
): Reporte {
  const { horarios, selecciones, fijas, previas } = datos;
  const entrada = { horarios, selecciones, fijas, previas };
  const resultado = asignarIncremental(entrada);
  const actual = [...fijas, ...resultado.asignaciones];

  const aqui = new Map<string, number>();
  const recibidas = new Map<string, number>();
  for (const a of actual) {
    aqui.set(a.idHorario, (aqui.get(a.idHorario) ?? 0) + 1);
    recibidas.set(a.idSeleccion, (recibidas.get(a.idSeleccion) ?? 0) + 1);
  }
  const marcaron = new Map<string, number>();
  for (const s of selecciones)
    for (const h of new Set(s.horarios))
      marcaron.set(h, (marcaron.get(h) ?? 0) + 1);
  const cuposDe = new Map(horarios.map((h) => [h.id, h.cantAyudantes]));

  const registradas = new Set(datos.registradas);
  const incompletos = selecciones
    .map((s) => ({
      idSeleccion: s.id,
      recibidas: Math.min(recibidas.get(s.id) ?? 0, s.cantAyudantias),
      maximo: s.cantAyudantias,
      registrada: registradas.has(s.id),
    }))
    .filter((a) => a.recibidas < a.maximo)
    .sort(
      (a, b) =>
        Number(a.recibidas > 0) - Number(b.recibidas > 0) ||
        b.maximo - b.recibidas - (a.maximo - a.recibidas),
    );

  const planes =
    resultado.sinCubrir.length === 0
      ? []
      : planesCompletos(
          // Los planes parten de la asignación recién calculada.
          { ...entrada, previas: resultado.asignaciones },
          {
            bloquesPropuestos: opciones.bloquesPropuestos,
            cantidad: opciones.cantidad,
          },
        );
  const deTipo = (tipo: PlanCompleto["tipo"]) =>
    planes.filter((p) => p.tipo === tipo);

  return {
    cuposCubiertos: resultado.cuposCubiertos,
    cuposTotales: resultado.cuposTotales,
    sinCubrir: resultado.sinCubrir.map(({ idHorario, faltan }) => ({
      idHorario,
      cupos: cuposDe.get(idHorario) ?? 0,
      faltan,
      marcaron: marcaron.get(idHorario) ?? 0,
      aqui: aqui.get(idHorario) ?? 0,
    })),
    incompletos,
    predefinidos: deTipo("predefinidos"),
    propuestos: deTipo("propuestos"),
    mixtos: deTipo("mixtos"),
    avisosVigentes: opciones.avisosVigentes ?? 0,
  };
}
