import {
  asignarIncremental,
  proponerSoluciones,
  type BloquePropuesto,
  type Propuesta,
} from "./algoritmo";
import type { EntradaEnLinea } from "./en-linea";

/** Por qué un horario quedó sin cubrir. */
export interface Diagnostico {
  cupos: number;
  faltan: number;
  /** Personas que marcaron el horario (sin contar quitas manuales). */
  marcaron: number;
  /** De ellas, las que ya están en este horario. */
  aqui: number;
}

export interface TarjetaReporte extends Diagnostico {
  idHorario: string;
  propuestas: Propuesta[];
}

export interface Reporte {
  cuposCubiertos: number;
  cuposTotales: number;
  /** Personas a las que todavía les faltan ayudantías, y cuántas en total. */
  conCapacidad: { personas: number; ayudantias: number };
  /** Una tarjeta por horario con cupos sin cubrir, en el orden de entrada. */
  tarjetas: TarjetaReporte[];
}

export interface OpcionesReporte {
  bloquesPropuestos?: readonly BloquePropuesto[];
  /** Quitas manuales ("idSeleccion|idHorario"): no se proponen de vuelta. */
  exclusiones?: ReadonlySet<string>;
  limite?: number;
}

/**
 * Reporte para el encargado (T23): cobertura, diagnóstico de cada horario
 * sin cubrir y las propuestas de proponerSoluciones (T22), sin proponer
 * devolver a alguien a un horario del que el encargado lo sacó.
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

  const conCapacidad = { personas: 0, ayudantias: 0 };
  for (const s of selecciones) {
    const libres = s.cantAyudantias - (recibidas.get(s.id) ?? 0);
    if (libres > 0) {
      conCapacidad.personas++;
      conCapacidad.ayudantias += libres;
    }
  }

  const excluidas = opciones.exclusiones ?? new Set<string>();
  const porHorario = new Map(
    proponerSoluciones(
      { ...entrada, previas: resultado.asignaciones },
      {
        bloquesPropuestos: opciones.bloquesPropuestos,
        limite: opciones.limite,
      },
    ).map((p) => [p.idHorario, p]),
  );
  const cuposDe = new Map(horarios.map((h) => [h.id, h.cantAyudantes]));

  return {
    cuposCubiertos: resultado.cuposCubiertos,
    cuposTotales: resultado.cuposTotales,
    conCapacidad,
    tarjetas: resultado.sinCubrir.map(({ idHorario, faltan }) => ({
      idHorario,
      cupos: cuposDe.get(idHorario) ?? 0,
      faltan,
      marcaron: marcaron.get(idHorario) ?? 0,
      aqui: aqui.get(idHorario) ?? 0,
      propuestas: (porHorario.get(idHorario)?.propuestas ?? []).filter(
        (p) =>
          p.tipo !== "fueraDeDisponibilidad" ||
          !excluidas.has(`${p.idSeleccion}|${idHorario}`),
      ),
    })),
  };
}
