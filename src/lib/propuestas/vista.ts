import type { Movimiento, Propuesta } from "../asignacion/algoritmo";
import type { Reporte, TarjetaReporte } from "../asignacion/reporte";
import { NOMBRE_DIA_CORTO, rangoHoras } from "../grilla";
import type { AccionPropuesta } from "./acciones";

/** Lo mínimo para nombrar un horario o un bloque. */
export interface Franja {
  dia: number;
  horaInicio: string;
  horaTermino: string;
  /** Etiqueta del horario ("Paralelo 1"), si tiene. */
  etiqueta?: string | null;
}

export interface PropuestaVista {
  clave: string;
  tipo: Propuesta["tipo"];
  titulo: string;
  /** Movimientos o detalle, ya redactados. */
  detalle: string[];
  /** "Quedarían 23 de 24 cupos cubiertos", si aplica. */
  cobertura: string | null;
  accion: AccionPropuesta;
}

export interface TarjetaVista {
  idHorario: string;
  titulo: string;
  faltan: number;
  diagnostico: string;
  propuestas: PropuestaVista[];
}

export interface ReporteVista {
  completo: boolean;
  resumen: string;
  tarjetas: TarjetaVista[];
}

export interface Nombres {
  horarios: ReadonlyMap<string, Franja>;
  bloques: ReadonlyMap<string, Franja>;
  personas: ReadonlyMap<string, string>;
}

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** "Lun 08:15–09:25" y, si tiene, " (Paralelo 1)". */
export function nombreFranja(f: Franja | undefined): string {
  if (!f) return "otro horario";
  const base = `${NOMBRE_DIA_CORTO[f.dia]} ${rangoHoras(f.horaInicio, f.horaTermino)}`;
  return f.etiqueta ? `${base} (${f.etiqueta})` : base;
}

/** Explica, en una frase, por qué el horario quedó sin cubrir. */
export function diagnosticar(t: TarjetaReporte): string {
  const necesita = `Necesita ${plural(t.cupos, "ayudante", "ayudantes")}`;
  if (t.marcaron === 0) return `${necesita}, pero nadie lo marcó.`;
  const otros = t.marcaron - t.aqui;
  if (otros === 0)
    return `${necesita}, pero solo ${t.marcaron === 1 ? "1 persona lo marcó" : `${t.marcaron} personas lo marcaron`} y ya ${t.marcaron === 1 ? "está" : "están"} aquí.`;
  return `${necesita} y lo ${t.marcaron === 1 ? "marcó 1 persona" : `marcaron ${t.marcaron} personas`}, pero ${otros === 1 ? "1 no puede" : `${otros} no pueden`} tomarlo sin dejar otro horario sin cubrir (ya tienen su máximo o un horario que choca).`;
}

function movimiento(m: Movimiento, n: Nombres): string {
  const quien = n.personas.get(m.idSeleccion) ?? "Alguien";
  const hacia =
    m.hacia === null
      ? "el horario nuevo"
      : nombreFranja(n.horarios.get(m.hacia));
  const fuera = m.fueraDeDisponibilidad ? " (no lo marcó)" : "";
  return m.desde === null
    ? `${quien} toma ${hacia}${fuera}`
    : `${quien} pasa de ${nombreFranja(n.horarios.get(m.desde))} ${m.hacia === null ? "al horario nuevo" : `a ${hacia}`}${fuera}`;
}

function propuesta(
  p: Propuesta,
  t: TarjetaReporte,
  i: number,
  n: Nombres,
): PropuestaVista {
  const clave = `${t.idHorario}-${i}`;
  const cobertura =
    "cobertura" in p
      ? `Quedarían ${p.cobertura.cuposCubiertos} de ${p.cobertura.cuposTotales} cupos cubiertos`
      : null;
  const movs =
    "movimientos" in p ? p.movimientos.map((m) => movimiento(m, n)) : [];
  switch (p.tipo) {
    case "traspasar":
      return {
        clave,
        tipo: p.tipo,
        titulo: `Pasar el cupo a ${nombreFranja(n.horarios.get(p.hacia))}`,
        detalle: movs,
        cobertura,
        accion: { tipo: "traspasar", desde: t.idHorario, hacia: p.hacia },
      };
    case "bloquePropuesto":
      return {
        clave,
        tipo: p.tipo,
        titulo: `Crear un horario el ${nombreFranja(n.bloques.get(p.idBloque))} y pasarle el cupo`,
        detalle: [
          `${p.postulantes === 1 ? "Lo propuso 1 persona" : `Lo propusieron ${p.postulantes} personas`} sin que hubiera horario.`,
          ...movs,
        ],
        cobertura,
        accion: {
          tipo: "bloquePropuesto",
          desde: t.idHorario,
          idBloque: p.idBloque,
        },
      };
    case "fueraDeDisponibilidad":
      return {
        clave,
        tipo: p.tipo,
        titulo: `Asignar a ${n.personas.get(p.idSeleccion) ?? "alguien"} aunque no marcó este horario`,
        detalle: movs,
        cobertura,
        accion: {
          tipo: "fueraDeDisponibilidad",
          idHorario: t.idHorario,
          idSeleccion: p.idSeleccion,
        },
      };
    case "avisar":
      return {
        clave,
        tipo: p.tipo,
        titulo: `Pedirle disponibilidad a ${plural(p.personas.length, "persona", "personas")}`,
        detalle: [
          ...p.personas.map(
            (a) =>
              `${n.personas.get(a.idSeleccion) ?? "Alguien"}: ${a.bloques.map((b) => nombreFranja(n.bloques.get(b))).join(", ")}`,
          ),
          "Si cualquiera marca uno de sus bloques, el horario recibe un ayudante más.",
        ],
        cobertura: null,
        accion: { tipo: "avisar", personas: p.personas },
      };
    case "bajarCupo":
      return {
        clave,
        tipo: p.tipo,
        titulo: `Bajar el cupo a ${t.cupos - 1}`,
        detalle: ["El horario queda con un ayudante menos."],
        cobertura,
        accion: { tipo: "bajarCupo", idHorario: t.idHorario },
      };
  }
}

/** Redacta el reporte para mostrarlo. */
export function armarVista(r: Reporte, n: Nombres): ReporteVista {
  const faltan = r.cuposTotales - r.cuposCubiertos;
  const completo = faltan === 0;
  const resumen = completo
    ? `Todos los cupos quedaron cubiertos (${r.cuposCubiertos} de ${r.cuposTotales}).`
    : `Faltan ${plural(faltan, "ayudante", "ayudantes")} en ${plural(r.tarjetas.length, "horario", "horarios")}${
        r.conCapacidad.personas > 0
          ? `, y a ${plural(r.conCapacidad.personas, "persona", "personas")} les ${r.conCapacidad.ayudantias === 1 ? "falta 1 ayudantía" : `faltan ${r.conCapacidad.ayudantias} ayudantías`} para su máximo`
          : ""
      }. Aplica una propuesta por vez: el reporte se recalcula después de cada una.`;
  return {
    completo,
    resumen,
    tarjetas: completo
      ? []
      : r.tarjetas.map((t) => ({
          idHorario: t.idHorario,
          titulo: nombreFranja(n.horarios.get(t.idHorario)),
          faltan: t.faltan,
          diagnostico: diagnosticar(t),
          propuestas: t.propuestas.map((p, i) => propuesta(p, t, i, n)),
        })),
  };
}
