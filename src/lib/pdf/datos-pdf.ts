/**
 * Datos del PDF de la asignación, ya ordenados y con los textos listos.
 * Separado del documento para poder probarlo sin generar el PDF.
 */

import { calcularCobertura, type Cobertura } from "../generacion/cobertura";
import { NOMBRE_DIA, rangoHoras } from "../grilla";
import type { CargaAyudante, HorarioResultado } from "../resultados/datos";

export interface FilaPdf {
  dia: string;
  horas: string;
  /** Etiqueta del bloque ("1-2"), o "" si no tiene. */
  bloque: string;
  /** Etiqueta del horario ("Paralelo 1"), o "Sin etiqueta". */
  horario: string;
  /** "2/3". */
  cupos: string;
  /** Nombres de los ayudantes; "(manual)" si fue un ajuste del encargado. */
  ayudantes: string[];
  /** Cupos sin cubrir. */
  faltan: number;
}

export interface AyudantePdf {
  nombre: string;
  asignadas: number;
  maximo: number;
}

export interface DatosPdf {
  asignacion: string;
  planilla: string;
  /** "Guardada el 28 dic, 14:30" o "Tentativa: todavía no se guarda". */
  estado: string;
  tentativa: boolean;
  /** "Generado el 28 dic, 15:00". */
  generado: string;
  cobertura: Cobertura;
  filas: FilaPdf[];
  ayudantes: AyudantePdf[];
  /** Nombres de quienes no tienen ninguna ayudantía. */
  sinAyudantia: string[];
}

const nombreDe = (p: { nombre: string; email: string }) => p.nombre || p.email;

export function armarDatosPdf(entrada: {
  asignacion: string;
  planilla: string;
  /** Fecha de guardado ya formateada, o null si no se ha guardado. */
  guardadaEn: string | null;
  /** Fecha de generación del PDF ya formateada. */
  ahora: string;
  /** Ya ordenados por día y hora (como los entrega listarResultados). */
  horarios: readonly HorarioResultado[];
  carga: readonly CargaAyudante[];
}): DatosPdf {
  const { horarios, carga } = entrada;
  const cubiertos = horarios.reduce(
    (n, h) => n + Math.min(h.asignados.length, h.cupos),
    0,
  );
  const totales = horarios.reduce((n, h) => n + h.cupos, 0);

  return {
    asignacion: entrada.asignacion,
    planilla: entrada.planilla,
    estado: entrada.guardadaEn
      ? `Guardada el ${entrada.guardadaEn}`
      : "Tentativa: todavía no se guarda y los participantes no la ven",
    tentativa: entrada.guardadaEn === null,
    generado: `Generado el ${entrada.ahora}`,
    cobertura: calcularCobertura(cubiertos, totales),
    filas: horarios.map((h) => ({
      dia: NOMBRE_DIA[h.dia],
      horas: rangoHoras(h.horaInicio, h.horaTermino),
      bloque: h.bloque ?? "",
      horario: h.etiqueta ?? "Sin etiqueta",
      cupos: `${Math.min(h.asignados.length, h.cupos)}/${h.cupos}`,
      ayudantes: h.asignados.map(
        (a) => `${nombreDe(a)}${a.origen === "manual" ? " (manual)" : ""}`,
      ),
      faltan: Math.max(0, h.cupos - h.asignados.length),
    })),
    ayudantes: carga.map((c) => ({
      nombre: nombreDe(c),
      asignadas: c.asignados,
      maximo: c.maximo,
    })),
    sinAyudantia: carga.filter((c) => c.asignados === 0).map(nombreDe),
  };
}

/** Nombre del archivo: "asignacion-ayudantias-calculo-i.pdf". */
export function nombreArchivoPdf(asignacion: string): string {
  const base = asignacion
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `asignacion-${base || "ayudantias"}.pdf`;
}
