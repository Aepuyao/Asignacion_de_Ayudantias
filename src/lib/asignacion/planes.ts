/**
 * Planes completos para cubrir la asignación (T25).
 *
 * proponerSoluciones (T22) cubre un cupo por propuesta. Un plan, en cambio,
 * traslada a la vez todos los cupos sin cubrir que se pueda y deja la mayor
 * cobertura posible. Hay tres tipos:
 *
 * - predefinidos: los cupos pasan a horarios que definió el encargado.
 * - propuestos: pasan a bloques sin horario que marcaron postulantes (se
 *   crean horarios nuevos).
 * - mixtos: usan al menos un destino de cada clase.
 *
 * Se resuelve como un flujo de costo mínimo sobre la asignación actual:
 *
 *   origen ─▶ selección ─▶ grupo ─▶ punto ─▶ destino ─▶ sumidero
 *                                     └──▶ reubicar ──┘
 *
 * Un punto es un horario o un bloque propuesto. Del horario al destino caben
 * sus cupos; a "reubicar" llegan los cupos que el plan agrega a cada punto
 * (sin límite), y del destino al sumidero caben los cupos totales: así, por
 * cada cupo agregado hay uno que sobra en algún horario, que es el que se
 * traslada. Se parte de la asignación actual, que queda congelada en las
 * aristas del origen, así que nadie pierde ayudantías; al terminar, el flujo
 * es máximo.
 *
 * El costo ordena, en este orden: repartir la carga (la k-ésima ayudantía de
 * una persona cuesta k), trasladar pocos cupos, trasladarlos cerca de los
 * horarios sin cubrir y mover a pocas personas. Para obtener planes distintos
 * se penalizan los destinos que ya usaron los planes anteriores.
 */

import {
  asignarIncremental,
  chocan,
  type BloquePropuesto,
  type Cobertura,
  type EntradaAsignacion,
} from "./algoritmo";

export type TipoPlan = "predefinidos" | "propuestos" | "mixtos";

/** Un horario existente o un bloque propuesto sin horario. */
export type Destino = { idHorario: string } | { idBloque: string };

/** Cupos que pasan de un horario a otro horario o a un bloque propuesto. */
export interface Traslado {
  desde: string;
  hacia: Destino;
  cupos: number;
}

/** Una persona cambia de horario o recibe uno más (desde null). */
export interface MovimientoPlan {
  idSeleccion: string;
  desde: string | null;
  hacia: Destino;
}

export interface PlanCompleto {
  tipo: TipoPlan;
  traslados: Traslado[];
  movimientos: MovimientoPlan[];
  cobertura: Cobertura;
  /** Cupos que siguen sin cubrir con este plan (0 si es completo). */
  faltan: number;
}

export interface OpcionesPlanes {
  /** Bloques sin horario que marcaron postulantes (seleccion_bloque). */
  bloquesPropuestos?: readonly BloquePropuesto[];
  /** Tipos de plan a calcular. Por defecto, los tres. */
  tipos?: readonly TipoPlan[];
  /** Máximo de planes por tipo. Por defecto, 3. */
  cantidad?: number;
}

const TIPOS: readonly TipoPlan[] = ["predefinidos", "propuestos", "mixtos"];

// Pesos del costo: cada término domina a los siguientes en un camino.
const NIVEL = 10_000_000;
const REUBICAR = 100_000;
const PENALIDAD = 30_000;
const MOVER = 6; // como 1 hora de distancia
/** Horarios que se prueban como destino del traslado en un plan mixto. */
const CANDIDATOS = 12;
const INF = Number.MAX_SAFE_INTEGER;

/**
 * Planes que trasladan los cupos sin cubrir y dejan la mayor cobertura
 * posible, sin quitarle ayudantías a nadie respecto de la asignación en línea
 * (asignarIncremental a partir de `previas`). Hasta `cantidad` planes por
 * tipo, distintos en sus destinos, en el orden de `tipos`. Un tipo sin forma
 * de mejorar la cobertura no trae planes; si no alcanza para cubrir todo, el
 * plan es parcial (`faltan` > 0). Vacío si la asignación ya está completa.
 */
export function planesCompletos(
  entrada: EntradaAsignacion,
  opciones: OpcionesPlanes = {},
): PlanCompleto[] {
  const base = new Base(entrada, opciones.bloquesPropuestos ?? []);
  if (base.completa) return [];
  const cantidad = Math.max(0, Math.floor(opciones.cantidad ?? 3));
  return (opciones.tipos ?? TIPOS).flatMap((tipo) =>
    base.planes(tipo, cantidad),
  );
}

// ---------------------------------------------------------------------------
// Datos comunes a todos los planes
// ---------------------------------------------------------------------------

interface Punto {
  destino: Destino;
  clave: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
  /** Índice del horario, o -1 si es un bloque propuesto. */
  horario: number;
  /** Cuánto cuesta agregarle un cupo (distancia a lo que falta). */
  lejania: number;
}

interface Persona {
  id: string;
  /** Ayudantías que aún puede recibir del algoritmo (máximo − fijas). */
  capacidad: number;
  /** Índices de punto que puede recibir, agrupados por choque. */
  grupos: number[][];
  /** Puntos (horarios) que tiene hoy por el algoritmo. */
  actuales: Set<number>;
}

class Base {
  readonly completa: boolean;
  private readonly puntos: Punto[] = [];
  private readonly personas: Persona[] = [];
  /** Cupos libres de cada horario para el algoritmo (cupos − fijas). */
  private readonly libres: number[];
  /** Horarios sin cubrir hoy, para preferirlos como origen del traslado. */
  private readonly sinCubrir: Set<number>;
  private readonly cuposTotales: number;
  private readonly cubiertosPorFijas: number;

  constructor(
    entrada: EntradaAsignacion,
    propuestos: readonly BloquePropuesto[],
  ) {
    const { horarios, selecciones, fijas = [] } = entrada;
    const actual = asignarIncremental(entrada);
    this.completa = actual.sinCubrir.length === 0;
    this.cuposTotales = actual.cuposTotales;

    const indice = new Map(horarios.map((h, i) => [h.id, i]));
    const fijasPorHorario = horarios.map(() => 0);
    const fijasDe = new Map<string, number[]>();
    for (const f of fijas) {
      const i = indice.get(f.idHorario);
      if (i === undefined) continue;
      fijasPorHorario[i]++;
      fijasDe.set(f.idSeleccion, [...(fijasDe.get(f.idSeleccion) ?? []), i]);
    }
    const cupos = horarios.map((h) => Math.max(0, Math.floor(h.cantAyudantes)));
    this.libres = cupos.map((c, i) => Math.max(0, c - fijasPorHorario[i]));
    this.cubiertosPorFijas = cupos.reduce(
      (t, c, i) => t + Math.min(c, fijasPorHorario[i]),
      0,
    );
    this.sinCubrir = new Set(
      actual.sinCubrir.map((s) => indice.get(s.idHorario)!),
    );

    const faltantes = [...this.sinCubrir].map((i) => horarios[i]);
    const lejania = (p: { dia: number; horaInicio: string }) =>
      Math.min(
        ...faltantes.map(
          (u) =>
            Math.abs(u.dia - p.dia) * 144 +
            Math.round(
              Math.abs(minutos(u.horaInicio) - minutos(p.horaInicio)) / 10,
            ),
        ),
      );

    horarios.forEach((h, i) =>
      this.puntos.push({
        destino: { idHorario: h.id },
        clave: `h:${h.id}`,
        dia: h.dia,
        horaInicio: h.horaInicio,
        horaTermino: h.horaTermino,
        horario: i,
        lejania: this.completa ? 0 : lejania(h),
      }),
    );
    const conHorario = new Set(horarios.map((h) => h.idBloque).filter(Boolean));
    const marcaronBloque = new Map<number, Set<string>>();
    for (const b of propuestos) {
      if (conHorario.has(b.idBloque)) continue;
      marcaronBloque.set(this.puntos.length, new Set(b.selecciones));
      this.puntos.push({
        destino: { idBloque: b.idBloque },
        clave: `b:${b.idBloque}`,
        dia: b.dia,
        horaInicio: b.horaInicio,
        horaTermino: b.horaTermino,
        horario: -1,
        lejania: this.completa ? 0 : lejania(b),
      });
    }

    const actualesDe = new Map<string, number[]>();
    for (const a of actual.asignaciones)
      actualesDe.set(a.idSeleccion, [
        ...(actualesDe.get(a.idSeleccion) ?? []),
        indice.get(a.idHorario)!,
      ]);

    for (const s of selecciones) {
      const propias = (fijasDe.get(s.id) ?? []).map((i) => horarios[i]);
      const compatible = (p: Punto) =>
        !propias.some((f) => f === horarios[p.horario] || chocan(f, p));
      const horariosPropios = [
        ...new Set(
          s.horarios
            .map((id) => indice.get(id))
            .filter((i): i is number => i !== undefined),
        ),
      ].filter((i) => compatible(this.puntos[i]));
      const bloquesPropios = [...marcaronBloque]
        .filter(([, quienes]) => quienes.has(s.id))
        .map(([p]) => p)
        .filter((p) => compatible(this.puntos[p]));
      const actuales = new Set(actualesDe.get(s.id) ?? []);
      this.personas.push({
        id: s.id,
        capacidad: Math.max(
          0,
          Math.floor(s.cantAyudantias) - (fijasDe.get(s.id)?.length ?? 0),
        ),
        grupos: this.agrupar(horariosPropios, bloquesPropios, actuales),
        actuales,
      });
    }
  }

  /**
   * Grupos de choque de una persona entre sus propios puntos (de a uno por
   * grupo). Un bloque propuesto que juntaría en un grupo dos horarios que ya
   * tiene se descarta para esa persona.
   */
  private agrupar(
    horarios: number[],
    bloques: number[],
    actuales: Set<number>,
  ): number[][] {
    const padre = new Map<number, number>();
    const raiz = (x: number): number => {
      let r = x;
      while (padre.get(r) !== r) r = padre.get(r)!;
      padre.set(x, r);
      return r;
    };
    const unir = (a: number, b: number) => padre.set(raiz(a), raiz(b));
    for (const h of horarios) padre.set(h, h);
    for (let i = 0; i < horarios.length; i++)
      for (let j = i + 1; j < horarios.length; j++)
        if (chocan(this.puntos[horarios[i]], this.puntos[horarios[j]]))
          unir(horarios[i], horarios[j]);

    for (const b of bloques) {
      const vecinos = [...padre.keys()].filter((p) =>
        chocan(this.puntos[p], this.puntos[b]),
      );
      const conActual = new Set(
        [...padre.keys()]
          .filter((p) => actuales.has(p))
          .map(raiz)
          .filter((r) => vecinos.some((v) => raiz(v) === r)),
      );
      if (conActual.size > 1) continue;
      padre.set(b, b);
      for (const v of vecinos) unir(v, b);
    }

    const grupos = new Map<number, number[]>();
    for (const p of padre.keys()) {
      const r = raiz(p);
      grupos.set(r, [...(grupos.get(r) ?? []), p]);
    }
    return [...grupos.values()];
  }

  // -------------------------------------------------------------------------
  // Planes de un tipo
  // -------------------------------------------------------------------------

  planes(tipo: TipoPlan, cantidad: number): PlanCompleto[] {
    const usados = new Map<string, number>();
    const firmas = new Set<string>();
    const planes: PlanCompleto[] = [];
    for (
      let intento = 0;
      planes.length < cantidad && intento < 2 * cantidad;
      intento++
    ) {
      const plan = this.resolver(tipo, usados);
      if (!plan) break;
      const destinos = plan.traslados
        .map((t) => `${claveDestino(t.hacia)}×${t.cupos}`)
        .sort();
      for (const t of plan.traslados) {
        const clave = claveDestino(t.hacia);
        usados.set(clave, (usados.get(clave) ?? 0) + 1);
      }
      const firma = destinos.join(",");
      if (firmas.has(firma)) continue;
      firmas.add(firma);
      planes.push(plan);
    }
    return planes;
  }

  private resolver(
    tipo: TipoPlan,
    usados: ReadonlyMap<string, number>,
  ): PlanCompleto | null {
    if (tipo !== "mixtos") return this.construir(tipo, usados, -1);
    // En los mixtos se elige primero el horario que recibe el cupo
    // trasladado, del más barato al más caro.
    const costo = (i: number) =>
      this.puntos[i].lejania +
      PENALIDAD * (usados.get(this.puntos[i].clave) ?? 0);
    const candidatos = this.puntos
      .map((_, i) => i)
      .filter((i) => this.puntos[i].horario >= 0)
      .sort((a, b) => costo(a) - costo(b))
      .slice(0, CANDIDATOS);
    for (const h of candidatos) {
      const plan = this.construir(tipo, usados, h);
      if (plan) return plan;
    }
    return null;
  }

  /**
   * Un plan del tipo; en los mixtos, con un cupo trasladado al punto
   * `forzado` (un horario).
   */
  private construir(
    tipo: TipoPlan,
    usados: ReadonlyMap<string, number>,
    forzado: number,
  ): PlanCompleto | null {
    const red = new RedCostos();
    const origen = red.nodo();
    const destino = red.nodo();
    const sumidero = red.nodo();
    const reubicar = red.nodo();
    const deHorarios = red.nodo();
    const deBloques = red.nodo();
    const nodoPunto = this.puntos.map(() => red.nodo());

    const aristaDestino = this.puntos.map((p, i) =>
      p.horario >= 0
        ? red.arista(nodoPunto[i], destino, this.libres[p.horario], 0)
        : -1,
    );
    const usaHorarios = tipo !== "propuestos";
    const usaBloques = tipo !== "predefinidos";
    const aristaReubicar = this.puntos.map((p, i) => {
      const esHorario = p.horario >= 0;
      if (esHorario ? !usaHorarios : !usaBloques) return -1;
      return red.arista(
        nodoPunto[i],
        esHorario ? deHorarios : deBloques,
        INF,
        REUBICAR + p.lejania + PENALIDAD * (usados.get(p.clave) ?? 0),
      );
    });
    // En los mixtos, una arista de un cupo por clase se fuerza primero y no
    // se puede deshacer; el resto pasa por la arista libre.
    const forzadas = [
      red.arista(deHorarios, reubicar, 0, 0),
      red.arista(deBloques, reubicar, 0, 0),
    ];
    const libres = [
      red.arista(deHorarios, reubicar, tipo === "mixtos" ? 0 : INF, 0),
      red.arista(deBloques, reubicar, tipo === "mixtos" ? 0 : INF, 0),
    ];
    red.arista(reubicar, destino, INF, 0);
    const total = red.arista(
      destino,
      sumidero,
      this.libres.reduce((a, b) => a + b, 0),
      0,
    );

    const aristaPar = new Map<string, number>();
    this.personas.forEach((persona, s) => {
      if (persona.capacidad === 0) return;
      const nodo = red.nodo();
      const niveles: number[] = [];
      for (let k = 1; k <= persona.capacidad; k++)
        niveles.push(red.arista(origen, nodo, 1, k * NIVEL));
      let recibidas = 0;
      for (const grupo of persona.grupos) {
        const nodoGrupo = red.nodo();
        const entrada = red.arista(nodo, nodoGrupo, 1, 0);
        let grupoUsado = false;
        for (const p of grupo) {
          const actual = persona.actuales.has(p);
          const arista = red.arista(
            nodoGrupo,
            nodoPunto[p],
            1,
            actual ? 0 : MOVER,
          );
          aristaPar.set(`${s}|${p}`, arista);
          if (actual && !grupoUsado && recibidas < persona.capacidad) {
            grupoUsado = true;
            // La asignación actual es el flujo inicial.
            red.empujar([
              niveles[recibidas++],
              entrada,
              arista,
              aristaDestino[p],
              total,
            ]);
          }
        }
      }
      // Lo que ya tiene no se puede quitar; lo que el plan le agrega, sí.
      for (let k = 0; k < recibidas; k++) red.congelar(niveles[k]);
    });

    // Volver a un horario por su arista normal y salir por la de reubicar no
    // traslada nada: la unidad sigue en el mismo horario.
    const vetadas = new Map<number, number>();
    this.puntos.forEach((p, i) => {
      if (p.horario >= 0 && aristaReubicar[i] >= 0)
        vetadas.set(aristaReubicar[i], aristaDestino[i] ^ 1);
    });

    if (tipo === "mixtos") {
      // Se completa la asignación sin trasladar nada; después, un cupo a un
      // horario y uno a un bloque, que quedan fijos. Si no se puede, no hay
      // plan mixto.
      while (red.aumentar(origen, sumidero));
      // El cupo trasladado al horario debe sobrar en él: el horario ya tiene
      // que estar lleno, y después no puede perder a nadie.
      while (red.residual(aristaDestino[forzado]) > 0)
        if (
          !red.forzar(
            aristaDestino[forzado],
            origen,
            sumidero,
            vetadas,
            new Set([aristaReubicar[forzado]]),
          )
        )
          return null;
      const otros = new Set(
        aristaReubicar.filter(
          (a, i) => i !== forzado && this.puntos[i].horario >= 0,
        ),
      );
      if (!red.forzar(forzadas[0], origen, sumidero, vetadas, otros))
        return null;
      red.congelar(aristaDestino[forzado]);
      red.congelar(aristaReubicar[forzado]);
      if (!red.forzar(forzadas[1], origen, sumidero, vetadas, new Set()))
        return null;
      for (const libre of libres) red.abrir(libre, INF);
    }
    while (red.aumentar(origen, sumidero));

    // Leer el plan. Un cupo trasladado a un horario que todavía tiene cupos
    // libres no es un traslado: se cuenta como cupo normal.
    const agregados = this.puntos.map((_, i) =>
      aristaReubicar[i] < 0 ? 0 : red.flujo(aristaReubicar[i]),
    );
    const ocupados = this.puntos.map((p, i) =>
      p.horario >= 0 ? red.flujo(aristaDestino[i]) : 0,
    );
    this.puntos.forEach((p, i) => {
      if (p.horario < 0) return;
      const k = Math.min(agregados[i], this.libres[p.horario] - ocupados[i]);
      agregados[i] -= k;
      ocupados[i] += k;
    });
    const aHorarios = agregados.reduce(
      (t, n, i) => t + (this.puntos[i].horario >= 0 ? n : 0),
      0,
    );
    const aBloques = agregados.reduce((t, n) => t + n, 0) - aHorarios;
    if (aHorarios + aBloques === 0) return null;
    if (tipo === "mixtos" && (aHorarios === 0 || aBloques === 0)) return null;

    const asignados = red.flujo(total);
    const cuposCubiertos = this.cubiertosPorFijas + asignados;

    return {
      tipo,
      traslados: this.traslados(agregados, ocupados),
      movimientos: this.movimientos(aristaPar, red),
      cobertura: { cuposCubiertos, cuposTotales: this.cuposTotales },
      faltan: this.cuposTotales - cuposCubiertos,
    };
  }

  /**
   * Empareja cada cupo agregado con un cupo que sobra en algún horario, el
   * más cercano, prefiriendo los horarios que hoy están sin cubrir.
   */
  private traslados(agregados: number[], ocupados: number[]): Traslado[] {
    const sobrantes: number[] = [];
    this.puntos.forEach((p, i) => {
      if (p.horario < 0) return;
      for (let k = ocupados[i]; k < this.libres[p.horario]; k++)
        sobrantes.push(i);
    });
    sobrantes.sort(
      (a, b) =>
        Number(this.sinCubrir.has(this.puntos[b].horario)) -
        Number(this.sinCubrir.has(this.puntos[a].horario)),
    );
    const total = agregados.reduce((a, b) => a + b, 0);
    const fuentes = sobrantes.slice(0, total);

    const cuenta = new Map<string, Traslado>();
    agregados.forEach((n, hacia) => {
      for (let k = 0; k < n; k++) {
        let mejor = 0;
        for (let j = 1; j < fuentes.length; j++)
          if (
            distancia(this.puntos[fuentes[j]], this.puntos[hacia]) <
            distancia(this.puntos[fuentes[mejor]], this.puntos[hacia])
          )
            mejor = j;
        const [desde] = fuentes.splice(mejor, 1);
        const clave = `${desde}|${hacia}`;
        const t = cuenta.get(clave);
        if (t) t.cupos++;
        else
          cuenta.set(clave, {
            desde: (this.puntos[desde].destino as { idHorario: string })
              .idHorario,
            hacia: this.puntos[hacia].destino,
            cupos: 1,
          });
      }
    });
    return [...cuenta.values()];
  }

  /** Qué horario deja y cuál recibe cada persona que cambia. */
  private movimientos(
    aristaPar: ReadonlyMap<string, number>,
    red: RedCostos,
  ): MovimientoPlan[] {
    const movimientos: MovimientoPlan[] = [];
    this.personas.forEach((persona, s) => {
      const nuevos = new Set<number>();
      for (const grupo of persona.grupos)
        for (const p of grupo) {
          const a = aristaPar.get(`${s}|${p}`);
          if (a !== undefined && red.flujo(a) > 0) nuevos.add(p);
        }
      const deja = [...persona.actuales].filter((p) => !nuevos.has(p));
      const recibe = [...nuevos].filter((p) => !persona.actuales.has(p));
      for (const hacia of recibe) {
        let desde: number | null = null;
        for (const d of deja)
          if (
            desde === null ||
            distancia(this.puntos[d], this.puntos[hacia]) <
              distancia(this.puntos[desde], this.puntos[hacia])
          )
            desde = d;
        if (desde !== null) deja.splice(deja.indexOf(desde), 1);
        movimientos.push({
          idSeleccion: persona.id,
          desde:
            desde === null
              ? null
              : (this.puntos[desde].destino as { idHorario: string }).idHorario,
          hacia: this.puntos[hacia].destino,
        });
      }
    });
    return movimientos;
  }
}

function claveDestino(d: Destino): string {
  return "idHorario" in d ? `h:${d.idHorario}` : `b:${d.idBloque}`;
}

function distancia(
  a: { dia: number; horaInicio: string },
  b: { dia: number; horaInicio: string },
): number {
  return (
    Math.abs(a.dia - b.dia) * 1440 +
    Math.abs(minutos(a.horaInicio) - minutos(b.horaInicio))
  );
}

function minutos(hora: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hora.trim());
  if (!m) throw new Error(`Hora no válida: "${hora}"`);
  return Number(m[1]) * 60 + Number(m[2]);
}

// ---------------------------------------------------------------------------
// Red con costos
// ---------------------------------------------------------------------------

/**
 * Red de flujo con costos; aristas en arreglos paralelos (i ^ 1 es la
 * inversa). Aumenta de a una unidad por el camino de menor costo (Dijkstra
 * con potenciales), sin volver nunca a entrar al origen.
 */
class RedCostos {
  private readonly hacia: number[] = [];
  private readonly capacidad: number[] = [];
  private readonly costo: number[] = [];
  private readonly flujos: number[] = [];
  private readonly salientes: number[][] = [];
  private potencial: number[] = [];
  /** Hay que recalcular los potenciales (se abrieron aristas). */
  private sucio = false;

  nodo(): number {
    this.salientes.push([]);
    return this.salientes.length - 1;
  }

  arista(de: number, a: number, capacidad: number, costo: number): number {
    const i = this.hacia.length;
    this.hacia.push(a, de);
    this.capacidad.push(capacidad, 0);
    this.costo.push(costo, -costo);
    this.flujos.push(0, 0);
    this.salientes[de].push(i);
    this.salientes[a].push(i + 1);
    return i;
  }

  flujo(arista: number): number {
    return this.flujos[arista];
  }

  /** Cuánto más puede pasar por la arista. */
  residual(arista: number): number {
    return this.capacidad[arista];
  }

  abrir(arista: number, capacidad: number): void {
    this.capacidad[arista] = capacidad - this.flujos[arista];
    this.sucio = true;
  }

  /** La unidad que ya pasó por la arista no se puede deshacer. */
  congelar(arista: number): void {
    this.capacidad[arista ^ 1] = 0;
  }

  /**
   * Hace pasar una unidad más por la arista y deja fijo su flujo (no puede
   * bajar). Si el flujo puede crecer por ella, aumenta; si no, redirige
   * flujo por un ciclo que la contiene, sin pasar por el sumidero (el total
   * no cambia) ni por las aristas `prohibidas`. Por el origen solo se deshace
   * lo que el plan agregó: lo de la asignación actual está congelado. False
   * si no se puede.
   */
  forzar(
    arista: number,
    origen: number,
    sumidero: number,
    vetadas: ReadonlyMap<number, number>,
    prohibidas: ReadonlySet<number>,
  ): boolean {
    const resto = this.capacidad[arista];
    const cerradas = [...prohibidas].filter(
      (a) => a >= 0 && this.capacidad[a] > 0,
    );
    for (const a of cerradas) this.capacidad[a] = -this.capacidad[a];
    try {
      // Con el flujo ya máximo, si aumenta es por la arista.
      const antes = this.flujos[arista];
      this.capacidad[arista] = 1;
      this.sucio = true;
      if (this.aumentar(origen, sumidero)) {
        this.capacidad[arista] = Math.max(0, resto - 1);
        this.congelar(arista);
        return this.flujos[arista] > antes;
      }
      this.capacidad[arista] = 0;
      const camino = this.ciclo(arista, [sumidero], vetadas);
      if (!camino) {
        this.capacidad[arista] = resto;
        return false;
      }
      this.capacidad[arista] = 1;
      this.pasar(arista);
      for (const a of camino) this.pasar(a);
      this.capacidad[arista] = Math.max(0, resto - 1);
      this.congelar(arista);
      return true;
    } finally {
      for (const a of cerradas) this.capacidad[a] = -this.capacidad[a];
      this.sucio = true;
    }
  }

  /**
   * Camino más barato en la red residual desde la cabeza de `arista` hasta
   * su cola (cierra un ciclo con ella, sin deshacerla por su inversa), sin
   * entrar a `evitar` ni tomar una arista `s` justo después de
   * `vetadas.get(s)`. Para respetar esa regla, cada nodo se recorre en dos
   * estados: llegando o no por una arista vetada.
   */
  private ciclo(
    arista: number,
    evitar: readonly number[],
    vetadas: ReadonlyMap<number, number>,
  ): number[] | null {
    const n = this.salientes.length;
    const previasVetadas = new Set(vetadas.values());
    const estado = (v: number, f: number) => 2 * v + f;
    const dist = new Array<number>(2 * n).fill(INF);
    const previa = new Array<number>(2 * n).fill(-1);
    const anterior = new Array<number>(2 * n).fill(-1);
    const enCola = new Array<boolean>(2 * n).fill(false);
    const vetados = new Set(evitar);
    const inicio = estado(this.hacia[arista], 0);
    const fin = this.hacia[arista ^ 1];
    dist[inicio] = 0;
    const cola = [inicio];
    enCola[inicio] = true;
    for (let k = 0; k < cola.length && k < 4 * n * n; k++) {
      const e = cola[k];
      enCola[e] = false;
      const u = e >> 1;
      const llego = previa[e];
      for (const a of this.salientes[u]) {
        const v = this.hacia[a];
        if (this.capacidad[a] <= 0 || vetados.has(v) || a === (arista ^ 1))
          continue;
        if (llego >= 0 && vetadas.get(a) === llego) continue;
        const sig = estado(v, previasVetadas.has(a) ? 1 : 0);
        const nd = dist[e] + this.costo[a];
        if (nd < dist[sig]) {
          dist[sig] = nd;
          previa[sig] = a;
          anterior[sig] = e;
          if (!enCola[sig]) {
            enCola[sig] = true;
            cola.push(sig);
          }
        }
      }
    }
    const llegada = [estado(fin, 0), estado(fin, 1)].reduce((a, b) =>
      dist[b] < dist[a] ? b : a,
    );
    if (dist[llegada] === INF) return null;
    const camino: number[] = [];
    for (let e = llegada; e !== inicio; e = anterior[e]) {
      camino.push(previa[e]);
      if (camino.length > 2 * n) return null; // no debería pasar
    }
    return camino.reverse();
  }

  /** Empuja una unidad por un camino dado (el flujo inicial). */
  empujar(camino: number[]): void {
    for (const a of camino) this.pasar(a);
  }

  private pasar(a: number): void {
    this.capacidad[a]--;
    this.capacidad[a ^ 1]++;
    if (a % 2 === 0) this.flujos[a]++;
    else this.flujos[a ^ 1]--;
  }

  /** Aumenta una unidad por el camino más barato. False si no hay camino. */
  aumentar(origen: number, destino: number): boolean {
    const n = this.salientes.length;
    if (this.potencial.length !== n || this.sucio) {
      this.potencial = this.bellmanFord(origen, [origen]).dist.map((d) =>
        d === INF ? 0 : d,
      );
      this.sucio = false;
    }
    const dist = new Array<number>(n).fill(INF);
    const previa = new Array<number>(n).fill(-1);
    // Cada nodo se cierra una vez: termina aunque algún costo reducido quede
    // negativo tras forzar un ciclo (el camino puede no ser el más barato).
    const cerrado = new Array<boolean>(n).fill(false);
    dist[origen] = 0;
    const cola = new Monticulo();
    cola.agregar(0, origen);
    while (!cola.vacio()) {
      const [d, u] = cola.sacar();
      if (cerrado[u] || d > dist[u]) continue;
      cerrado[u] = true;
      for (const a of this.salientes[u]) {
        const v = this.hacia[a];
        if (this.capacidad[a] <= 0 || v === origen || cerrado[v]) continue;
        const nd = d + this.costo[a] + this.potencial[u] - this.potencial[v];
        if (nd < dist[v]) {
          dist[v] = nd;
          previa[v] = a;
          cola.agregar(nd, v);
        }
      }
    }
    if (dist[destino] === INF) return false;
    for (let v = 0; v < n; v++) if (dist[v] < INF) this.potencial[v] += dist[v];
    for (let v = destino; v !== origen; v = this.hacia[previa[v] ^ 1])
      this.pasar(previa[v]);
    return true;
  }

  /**
   * Caminos más baratos desde `fuente` con costos negativos (SPFA), sin
   * entrar a los nodos de `evitar`. La red residual no tiene ciclos
   * negativos; por si acaso, se corta tras n pasadas.
   */
  private bellmanFord(
    fuente: number,
    evitar: readonly number[],
  ): { dist: number[]; previa: number[] } {
    const n = this.salientes.length;
    const dist = new Array<number>(n).fill(INF);
    const previa = new Array<number>(n).fill(-1);
    const enCola = new Array<boolean>(n).fill(false);
    const vetados = new Set(evitar);
    dist[fuente] = 0;
    const cola = [fuente];
    enCola[fuente] = true;
    for (let k = 0; k < cola.length && k < n * n; k++) {
      const u = cola[k];
      enCola[u] = false;
      for (const a of this.salientes[u]) {
        const v = this.hacia[a];
        if (this.capacidad[a] <= 0 || vetados.has(v)) continue;
        const nd = dist[u] + this.costo[a];
        if (nd < dist[v]) {
          dist[v] = nd;
          previa[v] = a;
          if (!enCola[v]) {
            enCola[v] = true;
            cola.push(v);
          }
        }
      }
    }
    return { dist, previa };
  }
}

/** Montículo binario de pares (prioridad, nodo). */
class Monticulo {
  private readonly datos: [number, number][] = [];

  vacio(): boolean {
    return this.datos.length === 0;
  }

  agregar(prioridad: number, nodo: number): void {
    const d = this.datos;
    d.push([prioridad, nodo]);
    let i = d.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (d[p][0] <= d[i][0]) break;
      [d[p], d[i]] = [d[i], d[p]];
      i = p;
    }
  }

  sacar(): [number, number] {
    const d = this.datos;
    const tope = d[0];
    const ultimo = d.pop()!;
    if (d.length > 0) {
      d[0] = ultimo;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < d.length && d[l][0] < d[m][0]) m = l;
        if (r < d.length && d[r][0] < d[m][0]) m = r;
        if (m === i) break;
        [d[m], d[i]] = [d[i], d[m]];
        i = m;
      }
    }
    return tope;
  }
}
