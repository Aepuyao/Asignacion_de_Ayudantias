import type {
  Destino,
  MovimientoPlan,
  PlanCompleto,
  Traslado,
} from "../asignacion/planes";
import type {
  AyudanteIncompleto,
  Diagnostico,
  Reporte,
} from "../asignacion/reporte";
import { NOMBRE_DIA_CORTO, rangoHoras } from "../grilla";

/** Lo mínimo para nombrar un horario o un bloque. */
export interface Franja {
  dia: number;
  horaInicio: string;
  horaTermino: string;
  /** Etiqueta del horario ("Paralelo 1"), si tiene. */
  etiqueta?: string | null;
}

export interface Nombres {
  horarios: ReadonlyMap<string, Franja>;
  bloques: ReadonlyMap<string, Franja>;
  personas: ReadonlyMap<string, string>;
}

export interface SinCubrirVista {
  idHorario: string;
  titulo: string;
  faltan: number;
  diagnostico: string;
}

export interface AyudanteVista {
  idSeleccion: string;
  nombre: string;
  detalle: string;
}

export interface PlanVista {
  clave: string;
  titulo: string;
  /** Traslados de cupos, ya redactados. */
  traslados: string[];
  /** Quiénes se mueven, ya redactado. */
  movimientos: string[];
  /** "Quedarían 24 de 24 cupos cubiertos". */
  cobertura: string;
  /** Cupos que siguen sin cubrir con este plan (0 si es completo). */
  faltan: number;
  /** Lo que se envía a aplicarPlan. */
  accion: Traslado[];
}

export interface ReporteVista {
  completo: boolean;
  resumen: string;
  /** "Hay 3 avisos del sistema vigentes…", o null si no hay. */
  avisos: string | null;
  sinCubrir: SinCubrirVista[];
  incompletos: AyudanteVista[];
  predefinidos: PlanVista[];
  propuestos: PlanVista[];
  mixtos: PlanVista[];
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
export function diagnosticar(t: Diagnostico): string {
  const necesita = `Necesita ${plural(t.cupos, "ayudante", "ayudantes")}`;
  if (t.marcaron === 0) return `${necesita}, pero nadie lo marcó.`;
  const otros = t.marcaron - t.aqui;
  if (otros === 0)
    return `${necesita}, pero solo ${t.marcaron === 1 ? "1 persona lo marcó" : `${t.marcaron} personas lo marcaron`} y ya ${t.marcaron === 1 ? "está" : "están"} aquí.`;
  return `${necesita} y lo ${t.marcaron === 1 ? "marcó 1 persona" : `marcaron ${t.marcaron} personas`}, pero ${otros === 1 ? "1 no puede" : `${otros} no pueden`} tomarlo sin dejar otro horario sin cubrir (ya tienen su máximo o un horario que choca).`;
}

function ayudante(a: AyudanteIncompleto, n: Nombres): AyudanteVista {
  const detalle = !a.registrada
    ? `No ha marcado disponibilidad (máximo ${a.maximo})`
    : a.recibidas === 0
      ? `Sin ayudantía (máximo ${a.maximo})`
      : `${a.recibidas} de ${a.maximo} ayudantías`;
  return {
    idSeleccion: a.idSeleccion,
    nombre: n.personas.get(a.idSeleccion) ?? "Alguien",
    detalle,
  };
}

function nombreDestino(d: Destino, n: Nombres): string {
  return "idHorario" in d
    ? nombreFranja(n.horarios.get(d.idHorario))
    : `un horario nuevo el ${nombreFranja(n.bloques.get(d.idBloque))}`;
}

function traslado(t: Traslado, n: Nombres): string {
  return `${plural(t.cupos, "cupo", "cupos")} de ${nombreFranja(n.horarios.get(t.desde))} a ${nombreDestino(t.hacia, n)}`;
}

function movimiento(m: MovimientoPlan, n: Nombres): string {
  const quien = n.personas.get(m.idSeleccion) ?? "Alguien";
  const hacia = nombreDestino(m.hacia, n);
  return m.desde === null
    ? `${quien} toma ${hacia}`
    : `${quien} pasa de ${nombreFranja(n.horarios.get(m.desde))} a ${hacia}`;
}

function plan(p: PlanCompleto, i: number, n: Nombres): PlanVista {
  return {
    clave: `${p.tipo}-${i}`,
    titulo: `Plan ${i + 1}`,
    traslados: p.traslados.map((t) => traslado(t, n)),
    movimientos: p.movimientos.map((m) => movimiento(m, n)),
    cobertura: `Quedarían ${p.cobertura.cuposCubiertos} de ${p.cobertura.cuposTotales} cupos cubiertos`,
    faltan: p.faltan,
    accion: p.traslados,
  };
}

/** Redacta el reporte para mostrarlo. */
export function armarVista(r: Reporte, n: Nombres): ReporteVista {
  const faltan = r.cuposTotales - r.cuposCubiertos;
  const completo = faltan === 0;
  const resumen = completo
    ? `La asignación está completa: todos los cupos quedaron cubiertos (${r.cuposCubiertos} de ${r.cuposTotales}).`
    : `Faltan ${plural(faltan, "ayudante", "ayudantes")} en ${plural(r.sinCubrir.length, "horario", "horarios")} (${r.cuposCubiertos} de ${r.cuposTotales} cupos cubiertos).`;
  const avisos =
    r.avisosVigentes === 0
      ? null
      : `${r.avisosVigentes === 1 ? "Hay 1 aviso del sistema vigente" : `Hay ${r.avisosVigentes} avisos del sistema vigentes`}: se les pidió a esas personas marcar bloques que completarían la asignación.`;
  const planes = (lista: PlanCompleto[]) =>
    completo ? [] : lista.map((p, i) => plan(p, i, n));
  return {
    completo,
    resumen,
    avisos,
    sinCubrir: completo
      ? []
      : r.sinCubrir.map((t) => ({
          idHorario: t.idHorario,
          titulo: nombreFranja(n.horarios.get(t.idHorario)),
          faltan: t.faltan,
          diagnostico: diagnosticar(t),
        })),
    incompletos: r.incompletos.map((a) => ayudante(a, n)),
    predefinidos: planes(r.predefinidos),
    propuestos: planes(r.propuestos),
    mixtos: planes(r.mixtos),
  };
}
