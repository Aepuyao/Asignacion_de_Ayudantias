/**
 * Asignación de ayudantes a horarios (T10, T22).
 *
 * Se resuelve como flujo máximo en esta red:
 *
 *   origen ─▶ selección ─▶ grupo de choque ─▶ horario ─▶ destino
 *
 * - origen → selección: una arista de capacidad 1 por cada horario que la
 *   persona puede recibir (cantAyudantias). La k-ésima es de "nivel k".
 * - selección → grupo: capacidad 1. Un grupo reúne los horarios de un mismo día
 *   que se solapan (directa o encadenadamente), así nadie recibe dos horarios
 *   que choquen.
 * - grupo → horario: capacidad 1, solo si la persona marcó ese horario.
 * - horario → destino: capacidad cantAyudantes.
 *
 * El flujo se calcula con Dinic por niveles: primero solo están abiertas las
 * aristas de nivel 1 (un horario por persona) y se maximiza el flujo; luego se
 * abren las de nivel 2 y se sigue aumentando sobre el flujo que ya hay, y así.
 * Un camino de aumento nunca vuelve a entrar al origen, así que nadie pierde lo
 * que recibió antes. Al final el flujo es máximo (la mayor cobertura posible) y
 * la carga queda repartida: es la misma solución que un flujo de costo mínimo
 * donde el k-ésimo horario de una persona cuesta k (las aristas del origen que
 * se pueden saturar juntas forman un matroide, y llenar por niveles es el
 * algoritmo voraz por costo creciente).
 *
 * La misma propiedad permite asignar en línea (asignarIncremental): se parte de
 * la asignación anterior como flujo inicial y se aumenta, así que quien ya
 * tenía ayudantías no las pierde cuando llega otra persona.
 *
 * Con la red residual del flujo máximo se responden además dos preguntas: qué
 * bloques le convendría marcar a una persona (bloquesQueAyudan) y cómo
 * completar los cupos que quedaron sin cubrir (proponerSoluciones).
 */

export interface HorarioEntrada {
  id: string;
  /**
   * Bloque de la planilla al que pertenece. Agrupa horarios para
   * bloquesQueAyudan y los avisos; si falta, se usa el día y la hora de inicio.
   */
  idBloque?: string;
  /** 1 = lunes … 7 = domingo. */
  dia: number;
  /** "HH:MM" o "HH:MM:SS", como lo entrega Postgres. */
  horaInicio: string;
  horaTermino: string;
  /** Ayudantes que necesita el horario. */
  cantAyudantes: number;
}

export interface SeleccionEntrada {
  id: string;
  /** Máximo de horarios que puede recibir. */
  cantAyudantias: number;
  /** Ids de los horarios en que puede hacer ayudantía. */
  horarios: readonly string[];
}

export interface Asignacion {
  idSeleccion: string;
  idHorario: string;
}

export interface ResultadoAsignacion {
  asignaciones: Asignacion[];
  cuposCubiertos: number;
  cuposTotales: number;
  /** Horarios que quedaron con cupos libres, en el orden de entrada. */
  sinCubrir: { idHorario: string; faltan: number }[];
}

export interface EntradaAsignacion {
  horarios: readonly HorarioEntrada[];
  selecciones: readonly SeleccionEntrada[];
  /**
   * Asignaciones que ya existen y se mantienen (los ajustes manuales del
   * encargado): ocupan su cupo, cuentan para el máximo de la persona y le
   * impiden recibir horarios que choquen con ellas.
   */
  fijas?: readonly Asignacion[];
  /**
   * Asignación automática anterior. Nadie recibe menos ayudantías que en ella,
   * aunque puede cambiar de horario dentro de lo que marcó. Las que ya no son
   * válidas (la persona desmarcó el horario, el horario bajó sus cupos, chocan
   * con una fija…) se descartan antes de calcular.
   */
  previas?: readonly Asignacion[];
}

/** Un cambio que implica aplicar una propuesta. */
export interface Movimiento {
  idSeleccion: string;
  /** Horario que deja, o null si es una ayudantía más para la persona. */
  desde: string | null;
  /** Horario que recibe, o null si es el horario nuevo de un bloque propuesto. */
  hacia: string | null;
  /** La persona no marcó el horario que recibe. */
  fueraDeDisponibilidad?: true;
}

export interface Cobertura {
  cuposCubiertos: number;
  cuposTotales: number;
}

export type Propuesta =
  | {
      /** Pasar un cupo del horario sin cubrir a otro horario existente. */
      tipo: "traspasar";
      hacia: string;
      movimientos: Movimiento[];
      cobertura: Cobertura;
    }
  | {
      /**
       * Pasar un cupo del horario sin cubrir a un horario nuevo en un bloque
       * que propusieron postulantes.
       */
      tipo: "bloquePropuesto";
      idBloque: string;
      /** Cuántas personas propusieron el bloque. */
      postulantes: number;
      movimientos: Movimiento[];
      cobertura: Cobertura;
    }
  | {
      /** Asignar a una persona al horario sin cubrir aunque no lo marcó. */
      tipo: "fueraDeDisponibilidad";
      idSeleccion: string;
      movimientos: Movimiento[];
      cobertura: Cobertura;
    }
  | {
      /**
       * Pedir disponibilidad: si cualquiera de estas personas marca cualquiera
       * de sus bloques, el horario recibe un ayudante más.
       */
      tipo: "avisar";
      personas: { idSeleccion: string; bloques: string[] }[];
    }
  | {
      /** Quitar un cupo al horario: la asignación queda completa en el papel. */
      tipo: "bajarCupo";
      cobertura: Cobertura;
    };

export interface PropuestasHorario {
  idHorario: string;
  faltan: number;
  propuestas: Propuesta[];
}

/** Bloque sin horario que marcaron postulantes (seleccion_bloque). */
export interface BloquePropuesto {
  idBloque: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
  /** Selecciones que marcaron el bloque. */
  selecciones: readonly string[];
}

export interface OpcionesPropuestas {
  bloquesPropuestos?: readonly BloquePropuesto[];
  /**
   * Máximo de propuestas de traspaso, de bloque propuesto y de fuera de
   * disponibilidad por horario (las mejores de cada tipo). Por defecto, 5.
   */
  limite?: number;
}

/**
 * Asigna ayudantes a horarios desde cero. El resultado trae en
 * `asignaciones` solo las nuevas; la cobertura (`cuposCubiertos` y
 * `sinCubrir`) considera también las fijas.
 */
export function asignar(
  horarios: readonly HorarioEntrada[],
  selecciones: readonly SeleccionEntrada[],
  fijas: readonly Asignacion[] = [],
): ResultadoAsignacion {
  return new Modelo({ horarios, selecciones, fijas }).resultado();
}

/**
 * Asigna en línea: parte de `previas` y nadie pierde ayudantías respecto de
 * ellas (gana quien llega primero). La cobertura es máxima. Devuelve la
 * asignación automática completa, no solo lo que cambió.
 */
export function asignarIncremental(
  entrada: EntradaAsignacion,
): ResultadoAsignacion {
  return new Modelo(entrada).resultado();
}

/**
 * Bloques que la persona no marcó y que le permitirían recibir una ayudantía
 * más sin que nadie pierda las suyas, considerando choques y movimientos en
 * cadena. Se calcula sobre la asignación incremental a partir de `previas`.
 * Ordenados por día y hora. Vacío si la persona ya tiene su máximo.
 *
 * Solo considera bloques con horarios en que la persona no tiene ninguno
 * marcado; quien llama debe descartar los bloques que ya marcó sin horario.
 * `excluidos` son horarios que la persona no puede recibir aunque los marque
 * (las quitas manuales del encargado).
 */
export function bloquesQueAyudan(
  entrada: EntradaAsignacion,
  idSeleccion: string,
  excluidos: Iterable<string> = [],
): string[] {
  return new Modelo(entrada).bloquesQueAyudan(idSeleccion, new Set(excluidos));
}

/**
 * Para cada horario con cupos sin cubrir, propuestas para cubrir un cupo más,
 * todas verificadas sobre la red residual. Se resuelve de a un cupo: tras
 * aplicar una, hay que volver a calcular. Vacío si la asignación está completa.
 */
export function proponerSoluciones(
  entrada: EntradaAsignacion,
  opciones: OpcionesPropuestas = {},
): PropuestasHorario[] {
  return new Modelo(entrada).proponer(opciones);
}

/** Bloques que se le piden a una persona para completar la asignación. */
export interface AvisoCompletar {
  idSeleccion: string;
  /** Bloques con horarios que no marcó, ordenados por día y hora. */
  bloques: string[];
}

/**
 * Avisos para completar la asignación (T24): a cada persona, los bloques que
 * no marcó y que, si los marca, cubren un cupo más sin que nadie pierda
 * ayudantías (por sí misma o cediendo su lugar a otra, en cadena). Se calcula
 * sobre la asignación incremental a partir de `previas`. Vacío si la
 * asignación está completa. `excluidos` son, por persona, los horarios de
 * los que el encargado la sacó: no se le piden.
 */
export function avisosParaCompletar(
  entrada: EntradaAsignacion,
  excluidos: ReadonlyMap<string, Iterable<string>> = new Map(),
): AvisoCompletar[] {
  return new Modelo(entrada).avisosParaCompletar(excluidos);
}

type Intervalo = Pick<HorarioEntrada, "dia" | "horaInicio" | "horaTermino">;

/** Dos horarios chocan si son el mismo día y sus intervalos se cruzan. */
export function chocan(a: Intervalo, b: Intervalo): boolean {
  return (
    a.dia === b.dia &&
    minutos(a.horaInicio) < minutos(b.horaTermino) &&
    minutos(b.horaInicio) < minutos(a.horaTermino)
  );
}

// ---------------------------------------------------------------------------
// Modelo: la red de flujo de una entrada, resuelta
// ---------------------------------------------------------------------------

/** Paso de un camino de aumento por una arista grupo → horario. */
interface Evento {
  tipo: "toma" | "deja";
  seleccion: number;
  /** Índice del horario, o -1 para el horario nuevo de un bloque propuesto. */
  horario: number;
  fuera?: boolean;
}

class Modelo {
  private readonly horarios: readonly HorarioEntrada[];
  private readonly selecciones: readonly SeleccionEntrada[];
  private readonly indiceHorario: Map<string, number>;
  private readonly indiceSeleccion: Map<string, number>;
  private readonly grupoDe: number[];
  /** Cupos de cada horario y cuántos ocupan las fijas. */
  private readonly cuposTotales: number[];
  private readonly ocupadosPorFijas: number[];
  /** Por selección: sus fijas, cuántos horarios más puede recibir y cuáles. */
  private readonly fijasDe: HorarioEntrada[][];
  private readonly capacidad: number[];
  private readonly disponibles: Set<number>[];

  private readonly red = new Red();
  private readonly origen: number;
  private readonly destino: number;
  private readonly nodoHorario: number[];
  /** Arista horario → destino, o -1 si el horario no tiene cupos libres. */
  private readonly aristaDestino: number[];
  /** Nodo de cada selección, o -1 si no puede recibir más horarios. */
  private readonly nodoSeleccion: number[];
  /** Aristas origen → selección; la de índice k - 1 es de nivel k. */
  private readonly niveles: number[][];
  private readonly nodoGrupo: Map<number, number>[];
  /** Arista grupo → horario de cada par "selección|horario". */
  private readonly aristaPar = new Map<string, number>();
  /** Aristas grupo → horario en orden de creación, y el par de cada una. */
  private readonly aristasAsignacion: number[] = [];
  private readonly parDeArista = new Map<
    number,
    { seleccion: number; horario: number; fuera?: boolean }
  >();
  /** Cómo deshacer los cambios hechos dentro de `temporal`. */
  private deshacer: (() => void)[] | null = null;

  constructor(entrada: EntradaAsignacion) {
    const { horarios, selecciones, fijas = [], previas = [] } = entrada;
    validarIds(horarios, "horario");
    validarIds(selecciones, "selección");
    this.horarios = horarios;
    this.selecciones = selecciones;
    this.indiceHorario = new Map(horarios.map((h, i) => [h.id, i]));
    this.indiceSeleccion = new Map(selecciones.map((s, i) => [s.id, i]));
    this.grupoDe = agruparChoques(horarios);

    this.cuposTotales = horarios.map((h) =>
      Math.max(0, Math.floor(h.cantAyudantes)),
    );
    this.ocupadosPorFijas = horarios.map(() => 0);
    this.fijasDe = selecciones.map(() => []);
    for (const f of fijas) {
      const i = this.indiceHorario.get(f.idHorario);
      if (i === undefined)
        throw new Error(
          `Asignación fija con horario desconocido: "${f.idHorario}"`,
        );
      const s = this.indiceSeleccion.get(f.idSeleccion);
      if (s === undefined)
        throw new Error(
          `Asignación fija con selección desconocida: "${f.idSeleccion}"`,
        );
      this.ocupadosPorFijas[i]++;
      this.fijasDe[s].push(horarios[i]);
    }

    this.capacidad = selecciones.map((s, k) =>
      Math.max(0, Math.floor(s.cantAyudantias) - this.fijasDe[k].length),
    );
    this.disponibles = selecciones.map(
      (s, k) =>
        new Set(
          [...new Set(s.horarios)]
            .map((id) => this.indiceHorario.get(id))
            .filter((i): i is number => i !== undefined)
            .filter((i) => this.compatibleConFijas(k, i))
            .sort((a, b) => a - b),
        ),
    );

    const red = this.red;
    this.origen = red.nodo();
    this.destino = red.nodo();
    this.nodoHorario = horarios.map(() => red.nodo());
    this.aristaDestino = horarios.map((_, i) => {
      const libres = this.cuposTotales[i] - this.ocupadosPorFijas[i];
      return libres > 0
        ? red.arista(this.nodoHorario[i], this.destino, libres)
        : -1;
    });
    this.nodoGrupo = selecciones.map(() => new Map());
    this.niveles = selecciones.map(() => []);
    // Una persona sin disponibilidad igual tiene su nodo, para las propuestas.
    // Las aristas del origen parten cerradas; se abren por niveles.
    this.nodoSeleccion = selecciones.map((_, s) => {
      if (this.capacidad[s] === 0) return -1;
      const nodo = red.nodo();
      for (let k = 0; k < this.capacidad[s]; k++)
        this.niveles[s].push(red.arista(this.origen, nodo, 0));
      return nodo;
    });
    selecciones.forEach((_, s) => {
      if (this.nodoSeleccion[s] < 0) return;
      for (const i of this.disponibles[s]) {
        const arista = this.conectar(s, i);
        this.aristaPar.set(`${s}|${i}`, arista);
        this.aristasAsignacion.push(arista);
      }
    });

    this.resolver(previas);
  }

  // -------------------------------------------------------------------------
  // Resolver y leer la asignación
  // -------------------------------------------------------------------------

  /** Carga las previas válidas como flujo inicial y aumenta por niveles. */
  private resolver(previas: readonly Asignacion[]): void {
    const red = this.red;
    const recibidas = this.selecciones.map(() => 0);
    const gruposUsados = this.selecciones.map(() => new Set<number>());
    const ocupados = this.horarios.map(() => 0);
    const vistos = new Set<string>();

    for (const p of previas) {
      const s = this.indiceSeleccion.get(p.idSeleccion);
      const i = this.indiceHorario.get(p.idHorario);
      if (s === undefined || i === undefined) continue;
      const clave = `${s}|${i}`;
      const g = this.grupoDe[i];
      const arista = this.aristaPar.get(clave);
      const destino = this.aristaDestino[i];
      if (
        arista === undefined || // ya no está en su disponibilidad
        vistos.has(clave) ||
        recibidas[s] >= this.capacidad[s] ||
        destino < 0 ||
        ocupados[i] >= red.capacidadInicial(destino) ||
        gruposUsados[s].has(g)
      )
        continue;

      vistos.add(clave);
      gruposUsados[s].add(g);
      ocupados[i]++;
      const nivel = this.niveles[s][recibidas[s]++];
      red.abrir(nivel, 1);
      red.empujar(nivel, 1);
      red.empujar(
        red.aristaEntre(this.nodoSeleccion[s], this.nodoGrupo[s].get(g)!),
        1,
      );
      red.empujar(arista, 1);
      red.empujar(destino, 1);
    }

    const maxNivel = Math.max(0, ...this.capacidad);
    for (let k = 0; k < maxNivel; k++) {
      this.selecciones.forEach((_, s) => {
        if (k < this.capacidad[s] && k >= recibidas[s])
          red.abrir(this.niveles[s][k], 1);
      });
      red.flujoMaximo(this.origen, this.destino);
    }
  }

  resultado(): ResultadoAsignacion {
    const asignaciones = this.aristasAsignacion
      .filter((a) => this.red.flujo(a) > 0)
      .map((a) => {
        const par = this.parDeArista.get(a)!;
        return {
          idSeleccion: this.selecciones[par.seleccion].id,
          idHorario: this.horarios[par.horario].id,
        };
      });

    let cuposCubiertos = 0;
    let cuposTotales = 0;
    const sinCubrir: ResultadoAsignacion["sinCubrir"] = [];
    this.horarios.forEach((h, i) => {
      const cupos = this.cuposTotales[i];
      const a = this.aristaDestino[i];
      const cubiertos = Math.min(
        cupos,
        this.ocupadosPorFijas[i] + (a < 0 ? 0 : this.red.flujo(a)),
      );
      cuposTotales += cupos;
      cuposCubiertos += cubiertos;
      if (cubiertos < cupos)
        sinCubrir.push({ idHorario: h.id, faltan: cupos - cubiertos });
    });
    return { asignaciones, cuposCubiertos, cuposTotales, sinCubrir };
  }

  // -------------------------------------------------------------------------
  // Bloques que ayudan a una persona
  // -------------------------------------------------------------------------

  bloquesQueAyudan(
    idSeleccion: string,
    excluidos: ReadonlySet<string> = new Set(),
  ): string[] {
    const s = this.indiceSeleccion.get(idSeleccion);
    if (s === undefined || this.nodoSeleccion[s] < 0) return [];
    const recibidas = this.niveles[s].reduce(
      (t, a) => t + this.red.flujo(a),
      0,
    );
    if (recibidas >= this.capacidad[s]) return [];

    const ayudan: string[] = [];
    for (const bloque of this.bloquesSinMarcar(s)) {
      const horarios = bloque.horarios.filter(
        (i) => !excluidos.has(this.horarios[i].id),
      );
      if (horarios.length === 0) continue;
      // Un camino desde la persona hasta el destino, sin pasar por el origen,
      // le da una ayudantía más sin quitarle ninguna a nadie.
      const sirve = this.temporal(() => {
        for (const i of horarios) this.conectar(s, i);
        const llegada = this.red.alcanzar(this.nodoSeleccion[s], [this.origen]);
        return llegada[this.destino] !== -1;
      });
      if (sirve) ayudan.push(bloque.id);
    }
    return ayudan;
  }

  // -------------------------------------------------------------------------
  // Propuestas para completar la asignación
  // -------------------------------------------------------------------------

  proponer(opciones: OpcionesPropuestas): PropuestasHorario[] {
    const actual = this.resultado();
    if (actual.sinCubrir.length === 0) return [];
    const limite = opciones.limite ?? 5;
    const red = this.red;
    const cobertura = (cubiertos: number, totales: number): Cobertura => ({
      cuposCubiertos: actual.cuposCubiertos + cubiertos,
      cuposTotales: actual.cuposTotales + totales,
    });
    /** Camino de aumento completo en la red actual, o null si no hay. */
    const aumentar = (): Evento[] | null => {
      const llegada = red.alcanzar(this.origen, []);
      return llegada[this.destino] === -1
        ? null
        : this.eventos(red.camino(llegada, this.origen, this.destino));
    };

    // Lo que se alcanza desde el origen en la red residual: los horarios a los
    // que conviene sumarles un cupo y las personas que podrían recibir uno más
    // (por sí mismas o cediendo su lugar a otra).
    const desdeOrigen = red.alcanzar(this.origen, [this.destino]);
    const alcanzado = (nodo: number) => nodo >= 0 && desdeOrigen[nodo] !== -1;
    const caminoHasta = (nodo: number) =>
      this.eventos(red.camino(desdeOrigen, this.origen, nodo));

    const traspasos: { i: number; movimientos: Movimiento[] }[] = [];
    this.horarios.forEach((_, i) => {
      if (alcanzado(this.nodoHorario[i]))
        traspasos.push({
          i,
          movimientos: this.movimientos(caminoHasta(this.nodoHorario[i])),
        });
    });

    // Bloques propuestos: un horario nuevo de un cupo, conectado a quienes lo
    // marcaron. No depende del horario sin cubrir.
    const enBloques = (opciones.bloquesPropuestos ?? []).flatMap((b, orden) => {
      const eventos = this.temporal(() => {
        const nuevo = red.nodo();
        red.arista(nuevo, this.destino, 1);
        for (const id of new Set(b.selecciones)) {
          const s = this.indiceSeleccion.get(id);
          if (s !== undefined) this.conectarNuevo(s, nuevo, b);
        }
        return aumentar();
      });
      return eventos
        ? [{ bloque: b, orden, movimientos: this.movimientos(eventos) }]
        : [];
    });

    return actual.sinCubrir.map(({ idHorario, faltan }) => {
      const u = this.indiceHorario.get(idHorario)!;
      const cerca = (a: Intervalo, b: Intervalo) =>
        compararDistancia(
          distancia(this.horarios[u], a),
          distancia(this.horarios[u], b),
        );
      const propuestas: Propuesta[] = [];

      for (const { i, movimientos } of traspasos
        .filter((t) => t.i !== u)
        .sort(
          (a, b) =>
            a.movimientos.length - b.movimientos.length ||
            cerca(this.horarios[a.i], this.horarios[b.i]) ||
            a.i - b.i,
        )
        .slice(0, limite))
        propuestas.push({
          tipo: "traspasar",
          hacia: this.horarios[i].id,
          movimientos,
          cobertura: cobertura(1, 0),
        });

      for (const { bloque, movimientos } of [...enBloques]
        .sort(
          (a, b) =>
            a.movimientos.length - b.movimientos.length ||
            cerca(a.bloque, b.bloque) ||
            new Set(b.bloque.selecciones).size -
              new Set(a.bloque.selecciones).size ||
            a.orden - b.orden,
        )
        .slice(0, limite))
        propuestas.push({
          tipo: "bloquePropuesto",
          idBloque: bloque.idBloque,
          postulantes: new Set(bloque.selecciones).size,
          movimientos,
          cobertura: cobertura(1, 0),
        });

      for (const { s, movimientos } of this.fueraDeDisponibilidad(
        u,
        alcanzado,
        caminoHasta,
        aumentar,
      ).slice(0, limite))
        propuestas.push({
          tipo: "fueraDeDisponibilidad",
          idSeleccion: this.selecciones[s].id,
          movimientos,
          cobertura: cobertura(1, 0),
        });

      const personas = this.avisos(u, alcanzado);
      if (personas.length > 0) propuestas.push({ tipo: "avisar", personas });

      propuestas.push({ tipo: "bajarCupo", cobertura: cobertura(0, -1) });
      return { idHorario, faltan, propuestas };
    });
  }

  /** Personas que pueden cubrir `u` si se les asigna aunque no lo marcaron. */
  private fueraDeDisponibilidad(
    u: number,
    alcanzado: (nodo: number) => boolean,
    caminoHasta: (nodo: number) => Evento[],
    aumentar: () => Evento[] | null,
  ): { s: number; movimientos: Movimiento[] }[] {
    const out: { s: number; movimientos: Movimiento[] }[] = [];
    this.selecciones.forEach((_, s) => {
      const nodo = this.nodoSeleccion[s];
      if (
        nodo < 0 ||
        this.disponibles[s].has(u) ||
        !this.compatibleConFijas(s, u)
      )
        return;
      let eventos: Evento[] | null;
      if (this.nodoGrupo[s].has(this.grupoDe[u])) {
        // Ya marcó un horario que choca con este: se prueba en la red.
        eventos = this.temporal(() => {
          this.conectar(s, u, true);
          return aumentar();
        });
      } else {
        // Sin choques, basta con llegar a la persona desde el origen.
        eventos = alcanzado(nodo)
          ? [
              ...caminoHasta(nodo),
              { tipo: "toma", seleccion: s, horario: u, fuera: true },
            ]
          : null;
      }
      if (eventos) out.push({ s, movimientos: this.movimientos(eventos) });
    });
    return out.sort(
      (a, b) => a.movimientos.length - b.movimientos.length || a.s - b.s,
    );
  }

  /**
   * Personas y bloques que pueden cubrir `u` si la persona marca el bloque:
   * desde el bloque se llega a `u` en la red residual.
   */
  private avisos(
    u: number,
    alcanzado: (nodo: number) => boolean,
  ): { idSeleccion: string; bloques: string[] }[] {
    const red = this.red;
    const haciaU = red.alcanzarInverso(this.nodoHorario[u], [
      this.origen,
      this.destino,
    ]);
    const personas: { idSeleccion: string; bloques: string[] }[] = [];
    this.selecciones.forEach((sel, s) => {
      const nodo = this.nodoSeleccion[s];
      if (nodo < 0) return;
      const bloques = this.bloquesSinMarcar(s)
        .filter((b) => {
          if (!b.horarios.some((i) => this.nodoGrupo[s].has(this.grupoDe[i])))
            return (
              alcanzado(nodo) &&
              b.horarios.some((i) => haciaU[this.nodoHorario[i]] === 1)
            );
          // Choca con algo que ya marcó: se prueba en la red.
          return this.temporal(() => {
            for (const i of b.horarios) this.conectar(s, i);
            const llegada = red.alcanzar(this.origen, [this.destino]);
            return llegada[this.nodoHorario[u]] !== -1;
          });
        })
        .map((b) => b.id);
      if (bloques.length > 0) personas.push({ idSeleccion: sel.id, bloques });
    });
    return personas;
  }

  // -------------------------------------------------------------------------
  // Avisos para completar la asignación
  // -------------------------------------------------------------------------

  avisosParaCompletar(
    excluidosPor: ReadonlyMap<string, Iterable<string>>,
  ): AvisoCompletar[] {
    if (this.resultado().sinCubrir.length === 0) return [];
    const red = this.red;
    // Todo camino de aumento termina en un horario con cupos libres: basta
    // con llegar al destino.
    const desdeOrigen = red.alcanzar(this.origen, [this.destino]);
    const haciaDestino = red.alcanzarInverso(this.destino, [this.origen]);
    const avisos: AvisoCompletar[] = [];
    this.selecciones.forEach((sel, s) => {
      const nodo = this.nodoSeleccion[s];
      if (nodo < 0) return;
      const excluidos = new Set(excluidosPor.get(sel.id) ?? []);
      const alcanzada = desdeOrigen[nodo] !== -1;
      const bloques: string[] = [];
      for (const b of this.bloquesSinMarcar(s)) {
        const horarios = b.horarios.filter(
          (i) => !excluidos.has(this.horarios[i].id),
        );
        if (horarios.length === 0) continue;
        const chocan = horarios.some((i) =>
          this.nodoGrupo[s].has(this.grupoDe[i]),
        );
        const sirve = !chocan
          ? alcanzada &&
            horarios.some((i) => haciaDestino[this.nodoHorario[i]] === 1)
          : // Choca con algo que ya marcó: se prueba en la red.
            this.temporal(() => {
              for (const i of horarios) this.conectar(s, i);
              return red.alcanzar(this.origen, [])[this.destino] !== -1;
            });
        if (sirve) bloques.push(b.id);
      }
      if (bloques.length > 0) avisos.push({ idSeleccion: sel.id, bloques });
    });
    return avisos;
  }

  // -------------------------------------------------------------------------
  // Utilidades
  // -------------------------------------------------------------------------

  private compatibleConFijas(s: number, i: number): boolean {
    const h = this.horarios[i];
    return !this.fijasDe[s].some((f) => f.id === h.id || chocan(f, h));
  }

  /**
   * Bloques con horarios en que la persona no marcó ninguno, con los horarios
   * que podría recibir (sin choques con sus fijas). Ordenados por día y hora.
   */
  private bloquesSinMarcar(s: number): { id: string; horarios: number[] }[] {
    const guardados = this.sinMarcarCache.get(s);
    if (guardados) return guardados;
    const marcados = new Set(this.selecciones[s].horarios);
    const bloques = this.bloques()
      .filter((b) => !b.horarios.some((i) => marcados.has(this.horarios[i].id)))
      .map((b) => ({
        id: b.id,
        horarios: b.horarios.filter((i) => this.compatibleConFijas(s, i)),
      }))
      .filter((b) => b.horarios.length > 0);
    this.sinMarcarCache.set(s, bloques);
    return bloques;
  }

  private readonly sinMarcarCache = new Map<
    number,
    { id: string; horarios: number[] }[]
  >();
  private bloquesCache: { id: string; horarios: number[] }[] | null = null;

  /** Bloques con horarios, ordenados por día y hora. */
  private bloques(): { id: string; horarios: number[] }[] {
    if (this.bloquesCache) return this.bloquesCache;
    const porId = new Map<
      string,
      { id: string; dia: number; inicio: number; horarios: number[] }
    >();
    this.horarios.forEach((h, i) => {
      const id = h.idBloque ?? `${h.dia}-${minutos(h.horaInicio)}`;
      let b = porId.get(id);
      if (!b) {
        b = { id, dia: h.dia, inicio: minutos(h.horaInicio), horarios: [] };
        porId.set(id, b);
      }
      b.horarios.push(i);
    });
    this.bloquesCache = [...porId.values()]
      .sort((a, b) => a.dia - b.dia || a.inicio - b.inicio)
      .map(({ id, horarios }) => ({ id, horarios }));
    return this.bloquesCache;
  }

  /** Nodo del grupo `g` de la persona, creándolo con su arista si falta. */
  private nodoGrupoDe(s: number, g: number): number {
    let nodo = this.nodoGrupo[s].get(g);
    if (nodo === undefined) {
      const nuevo = this.red.nodo();
      this.nodoGrupo[s].set(g, nuevo);
      this.red.arista(this.nodoSeleccion[s], nuevo, 1);
      this.deshacer?.push(() => this.nodoGrupo[s].delete(g));
      nodo = nuevo;
    }
    return nodo;
  }

  /** Agrega la arista grupo → horario de la persona. */
  private conectar(s: number, i: number, fuera = false): number {
    const arista = this.red.arista(
      this.nodoGrupoDe(s, this.grupoDe[i]),
      this.nodoHorario[i],
      1,
    );
    this.parDeArista.set(arista, { seleccion: s, horario: i, fuera });
    this.deshacer?.push(() => this.parDeArista.delete(arista));
    return arista;
  }

  /**
   * Conecta a la persona con el horario nuevo de un bloque propuesto. Si el
   * bloque choca con horarios de más de un grupo de la persona, se omite: no
   * se puede representar sin rehacer los grupos.
   */
  private conectarNuevo(s: number, nuevo: number, b: BloquePropuesto): void {
    if (this.nodoSeleccion[s] < 0 || this.fijasDe[s].some((f) => chocan(f, b)))
      return;
    const grupos = new Set(
      [...this.disponibles[s]]
        .filter((i) => chocan(this.horarios[i], b))
        .map((i) => this.grupoDe[i]),
    );
    if (grupos.size > 1) return;
    let nodo: number;
    if (grupos.size === 1) nodo = this.nodoGrupo[s].get([...grupos][0])!;
    else {
      nodo = this.red.nodo();
      this.red.arista(this.nodoSeleccion[s], nodo, 1);
    }
    const arista = this.red.arista(nodo, nuevo, 1);
    this.parDeArista.set(arista, { seleccion: s, horario: -1 });
    this.deshacer?.push(() => this.parDeArista.delete(arista));
  }

  /** Ejecuta `fn` con aristas temporales y deja la red como estaba. */
  private temporal<T>(fn: () => T): T {
    const punto = this.red.punto();
    const deshacer: (() => void)[] = [];
    this.deshacer = deshacer;
    try {
      return fn();
    } finally {
      for (const d of deshacer.reverse()) d();
      this.deshacer = null;
      this.red.volver(punto);
    }
  }

  /** Qué hace cada persona a lo largo de un camino de aumento. */
  private eventos(aristas: number[]): Evento[] {
    const eventos: Evento[] = [];
    for (const a of aristas) {
      const directa = this.parDeArista.get(a);
      if (directa) {
        eventos.push({
          tipo: "toma",
          seleccion: directa.seleccion,
          horario: directa.horario,
          fuera: directa.fuera,
        });
        continue;
      }
      const inversa = this.parDeArista.get(a ^ 1);
      if (inversa)
        eventos.push({
          tipo: "deja",
          seleccion: inversa.seleccion,
          horario: inversa.horario,
        });
    }
    return eventos;
  }

  /** Junta cada "deja" con el "toma" siguiente de la misma persona. */
  private movimientos(eventos: Evento[]): Movimiento[] {
    const id = (i: number) => (i < 0 ? null : this.horarios[i].id);
    const out: Movimiento[] = [];
    eventos.forEach((e, k) => {
      if (e.tipo !== "toma") return;
      const previo = eventos[k - 1];
      out.push({
        idSeleccion: this.selecciones[e.seleccion].id,
        desde:
          previo?.tipo === "deja" && previo.seleccion === e.seleccion
            ? id(previo.horario)
            : null,
        hacia: id(e.horario),
        ...(e.fuera ? { fueraDeDisponibilidad: true as const } : {}),
      });
    });
    return out;
  }
}

/** Qué tan lejos está `b` del horario `h`: mismo día primero. */
function distancia(h: Intervalo, b: Intervalo): number[] {
  return [
    h.dia === b.dia ? 0 : 1,
    Math.abs(h.dia - b.dia),
    Math.abs(minutos(h.horaInicio) - minutos(b.horaInicio)),
  ];
}

function compararDistancia(a: number[], b: number[]): number {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] - b[k];
  return 0;
}

/**
 * Devuelve, para cada horario, el número de su grupo de choque: los horarios
 * de un día que se solapan, directa o encadenadamente. Si A choca con B y B con
 * C, los tres quedan juntos aunque A y C no choquen; es una simplificación
 * conservadora que solo importa en planillas con bloques solapados.
 */
function agruparChoques(horarios: readonly HorarioEntrada[]): number[] {
  const grupo = new Array<number>(horarios.length);
  const orden = horarios
    .map((h, i) => ({
      i,
      dia: h.dia,
      inicio: minutos(h.horaInicio),
      fin: minutos(h.horaTermino),
    }))
    .sort((a, b) => a.dia - b.dia || a.inicio - b.inicio);

  let actual = -1;
  let dia = NaN;
  let finGrupo = -Infinity;
  for (const h of orden) {
    if (h.dia !== dia || h.inicio >= finGrupo) {
      actual++;
      dia = h.dia;
      finGrupo = h.fin;
    } else {
      finGrupo = Math.max(finGrupo, h.fin);
    }
    grupo[h.i] = actual;
  }
  return grupo;
}

function minutos(hora: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(hora.trim());
  if (!m) throw new Error(`Hora no válida: "${hora}"`);
  return Number(m[1]) * 60 + Number(m[2]);
}

function validarIds(items: readonly { id: string }[], nombre: string): void {
  const vistos = new Set<string>();
  for (const { id } of items) {
    if (vistos.has(id)) throw new Error(`Id de ${nombre} repetido: "${id}"`);
    vistos.add(id);
  }
}

// ---------------------------------------------------------------------------
// Red de flujo
// ---------------------------------------------------------------------------

/** Red de flujo; aristas en arreglos paralelos (i ^ 1 es la inversa). */
class Red {
  private destinoArista: number[] = [];
  private capacidad: number[] = [];
  /** Capacidad de cada arista sin contar el flujo. */
  private inicial: number[] = [];
  private salientes: number[][] = [];

  nodo(): number {
    this.salientes.push([]);
    return this.salientes.length - 1;
  }

  arista(desde: number, hasta: number, capacidad: number): number {
    const id = this.destinoArista.length;
    this.destinoArista.push(hasta, desde);
    this.capacidad.push(capacidad, 0);
    this.inicial.push(capacidad, 0);
    this.salientes[desde].push(id);
    this.salientes[hasta].push(id + 1);
    return id;
  }

  /** La arista desde → hasta. */
  aristaEntre(desde: number, hasta: number): number {
    const a = this.salientes[desde].find(
      (e) => e % 2 === 0 && this.destinoArista[e] === hasta,
    );
    if (a === undefined) throw new Error("Arista inexistente");
    return a;
  }

  /** Suma capacidad a una arista (para abrir un nivel cerrado). */
  abrir(arista: number, capacidad: number): void {
    this.capacidad[arista] += capacidad;
    this.inicial[arista] += capacidad;
  }

  capacidadInicial(arista: number): number {
    return this.inicial[arista];
  }

  /** Envía flujo por una arista. */
  empujar(arista: number, cantidad: number): void {
    this.capacidad[arista] -= cantidad;
    this.capacidad[arista ^ 1] += cantidad;
  }

  /** Flujo que pasa por una arista: la capacidad acumulada en su inversa. */
  flujo(arista: number): number {
    return this.capacidad[arista ^ 1];
  }

  /** Marca para volver a este estado con `volver`. */
  punto(): { aristas: number; nodos: number } {
    return { aristas: this.destinoArista.length, nodos: this.salientes.length };
  }

  /**
   * Quita los nodos y aristas agregados después de `punto`. Supone que entre
   * medio no se envió flujo.
   */
  volver(punto: { aristas: number; nodos: number }): void {
    for (let e = this.destinoArista.length - 2; e >= punto.aristas; e -= 2) {
      this.salientes[this.destinoArista[e]].pop();
      this.salientes[this.destinoArista[e + 1]].pop();
    }
    this.destinoArista.length = punto.aristas;
    this.capacidad.length = punto.aristas;
    this.inicial.length = punto.aristas;
    this.salientes.length = punto.nodos;
  }

  /**
   * BFS en la red residual desde `desde`, sin pasar por `bloqueados`. Devuelve
   * la arista por la que se llegó a cada nodo: -1 si no se alcanza, -2 en el
   * punto de partida.
   */
  alcanzar(desde: number, bloqueados: readonly number[]): Int32Array {
    const llegada = new Int32Array(this.salientes.length).fill(-1);
    for (const b of bloqueados) llegada[b] = -3;
    llegada[desde] = -2;
    const cola = [desde];
    for (let c = 0; c < cola.length; c++)
      for (const e of this.salientes[cola[c]]) {
        const v = this.destinoArista[e];
        if (this.capacidad[e] > 0 && llegada[v] === -1) {
          llegada[v] = e;
          cola.push(v);
        }
      }
    for (const b of bloqueados) if (llegada[b] === -3) llegada[b] = -1;
    return llegada;
  }

  /** Nodos desde los que se llega a `hacia` en la red residual (1 = sí). */
  alcanzarInverso(hacia: number, bloqueados: readonly number[]): Uint8Array {
    const alcanza = new Uint8Array(this.salientes.length);
    for (const b of bloqueados) alcanza[b] = 2;
    alcanza[hacia] = 1;
    const cola = [hacia];
    for (let c = 0; c < cola.length; c++)
      for (const e of this.salientes[cola[c]]) {
        // e va de cola[c] a w; su pareja e ^ 1 va de w a cola[c].
        const w = this.destinoArista[e];
        if (alcanza[w] === 0 && this.capacidad[e ^ 1] > 0) {
          alcanza[w] = 1;
          cola.push(w);
        }
      }
    for (const b of bloqueados) if (alcanza[b] === 2) alcanza[b] = 0;
    return alcanza;
  }

  /** Aristas del camino de `desde` a `hasta` según el resultado de alcanzar. */
  camino(llegada: Int32Array, desde: number, hasta: number): number[] {
    const aristas: number[] = [];
    for (let v = hasta; v !== desde; v = this.destinoArista[llegada[v] ^ 1])
      aristas.push(llegada[v]);
    return aristas.reverse();
  }

  /**
   * Dinic: aumenta el flujo actual hasta que sea máximo. En cada fase arma la
   * red por niveles con un BFS desde el origen y la satura con caminos que
   * solo avanzan de un nivel al siguiente.
   */
  flujoMaximo(origen: number, destino: number): void {
    const n = this.salientes.length;
    const nivel = new Int32Array(n);
    const siguiente = new Int32Array(n);

    const bfs = (): boolean => {
      nivel.fill(-1);
      nivel[origen] = 0;
      const cola = [origen];
      for (let c = 0; c < cola.length; c++) {
        const u = cola[c];
        for (const e of this.salientes[u]) {
          const v = this.destinoArista[e];
          if (this.capacidad[e] > 0 && nivel[v] < 0) {
            nivel[v] = nivel[u] + 1;
            cola.push(v);
          }
        }
      }
      return nivel[destino] >= 0;
    };

    // Busca un camino de aumento en la red por niveles y empuja por él.
    // `siguiente` recuerda qué aristas ya se agotaron, para no revisarlas otra vez.
    const avanzar = (u: number, limite: number): number => {
      if (u === destino) return limite;
      const aristas = this.salientes[u];
      for (; siguiente[u] < aristas.length; siguiente[u]++) {
        const e = aristas[siguiente[u]];
        const v = this.destinoArista[e];
        if (this.capacidad[e] <= 0 || nivel[v] !== nivel[u] + 1) continue;
        const paso = avanzar(v, Math.min(limite, this.capacidad[e]));
        if (paso > 0) {
          this.empujar(e, paso);
          return paso;
        }
      }
      return 0;
    };

    while (bfs()) {
      siguiente.fill(0);
      while (avanzar(origen, Infinity) > 0);
    }
  }
}
