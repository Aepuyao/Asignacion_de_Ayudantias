/**
 * Asignación de ayudantes a horarios (T10).
 *
 * Se resuelve como flujo máximo de costo mínimo:
 *
 *   origen ─▶ selección ─▶ grupo de choque ─▶ horario ─▶ destino
 *
 * - origen → selección: una arista de capacidad 1 por cada horario que la
 *   persona puede recibir (cantAyudantias). La k-ésima cuesta k, así que un
 *   segundo horario solo se entrega si no hay otra forma de cubrir ese cupo, y
 *   la carga queda repartida.
 * - selección → grupo: capacidad 1. Un grupo reúne los horarios de un mismo día
 *   que se solapan (directa o encadenadamente), así nadie recibe dos horarios
 *   que choquen.
 * - grupo → horario: capacidad 1, solo si la persona marcó ese horario.
 * - horario → destino: capacidad cantAyudantes.
 *
 * El flujo máximo cubre la mayor cantidad posible de cupos; entre todas las
 * soluciones con esa cobertura, el costo mínimo elige la más equilibrada.
 */

export interface HorarioEntrada {
  id: string;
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

/**
 * Asigna ayudantes a horarios.
 *
 * `fijas` son asignaciones que ya existen y se mantienen (los ajustes
 * manuales del encargado): ocupan su cupo, cuentan para el máximo de la
 * persona y le impiden recibir horarios que choquen con ellas. El resultado
 * trae en `asignaciones` solo las nuevas; la cobertura (`cuposCubiertos` y
 * `sinCubrir`) considera también las fijas.
 */
export function asignar(
  horarios: readonly HorarioEntrada[],
  selecciones: readonly SeleccionEntrada[],
  fijas: readonly Asignacion[] = [],
): ResultadoAsignacion {
  validarIds(horarios, "horario");
  validarIds(selecciones, "selección");
  if (fijas.length === 0) return asignarLibres(horarios, selecciones);

  const horarioPorId = new Map(horarios.map((h) => [h.id, h]));
  const seleccionPorId = new Map(selecciones.map((s) => [s.id, s]));
  const fijasPorHorario = new Map<string, number>();
  const fijasPorSeleccion = new Map<string, HorarioEntrada[]>();
  for (const f of fijas) {
    const h = horarioPorId.get(f.idHorario);
    if (!h)
      throw new Error(
        `Asignación fija con horario desconocido: "${f.idHorario}"`,
      );
    if (!seleccionPorId.has(f.idSeleccion))
      throw new Error(
        `Asignación fija con selección desconocida: "${f.idSeleccion}"`,
      );
    fijasPorHorario.set(h.id, (fijasPorHorario.get(h.id) ?? 0) + 1);
    fijasPorSeleccion.set(f.idSeleccion, [
      ...(fijasPorSeleccion.get(f.idSeleccion) ?? []),
      h,
    ]);
  }

  // Lo que queda libre después de las fijas.
  const horariosLibres = horarios.map((h) => ({
    ...h,
    cantAyudantes: Math.max(
      0,
      Math.floor(h.cantAyudantes) - (fijasPorHorario.get(h.id) ?? 0),
    ),
  }));
  const seleccionesLibres = selecciones.map((s) => {
    const propias = fijasPorSeleccion.get(s.id) ?? [];
    return {
      ...s,
      cantAyudantias: Math.max(
        0,
        Math.floor(s.cantAyudantias) - propias.length,
      ),
      horarios: s.horarios.filter((id) => {
        const h = horarioPorId.get(id);
        return !h || !propias.some((p) => p.id === id || chocan(p, h));
      }),
    };
  });

  const libres = asignarLibres(horariosLibres, seleccionesLibres);

  // Cobertura total: fijas más nuevas, sin pasar del cupo de cada horario.
  const asignadosPorHorario = new Map(fijasPorHorario);
  for (const a of libres.asignaciones)
    asignadosPorHorario.set(
      a.idHorario,
      (asignadosPorHorario.get(a.idHorario) ?? 0) + 1,
    );
  let cuposCubiertos = 0;
  let cuposTotales = 0;
  const sinCubrir: ResultadoAsignacion["sinCubrir"] = [];
  for (const h of horarios) {
    const cupos = Math.max(0, Math.floor(h.cantAyudantes));
    const cubiertos = Math.min(cupos, asignadosPorHorario.get(h.id) ?? 0);
    cuposTotales += cupos;
    cuposCubiertos += cubiertos;
    if (cubiertos < cupos)
      sinCubrir.push({ idHorario: h.id, faltan: cupos - cubiertos });
  }

  return {
    asignaciones: libres.asignaciones,
    cuposCubiertos,
    cuposTotales,
    sinCubrir,
  };
}

/** Asignación sin fijas (la red de flujo descrita arriba). */
function asignarLibres(
  horarios: readonly HorarioEntrada[],
  selecciones: readonly SeleccionEntrada[],
): ResultadoAsignacion {
  const grupoDe = agruparChoques(horarios);
  const indiceHorario = new Map(horarios.map((h, i) => [h.id, i]));

  const red = new Red();
  const origen = red.nodo();
  const destino = red.nodo();

  const nodoHorario = horarios.map(() => red.nodo());
  horarios.forEach((h, i) => {
    const cupos = Math.max(0, Math.floor(h.cantAyudantes));
    if (cupos > 0) red.arista(nodoHorario[i], destino, cupos, 0);
  });

  // Aristas grupo → horario, para leer la solución al final.
  const aristasAsignacion: {
    arista: number;
    seleccion: string;
    horario: string;
  }[] = [];

  for (const s of selecciones) {
    const disponibles = [...new Set(s.horarios)]
      .map((id) => indiceHorario.get(id))
      .filter((i): i is number => i !== undefined)
      .sort((a, b) => a - b);
    const maximo = Math.min(
      Math.max(0, Math.floor(s.cantAyudantias)),
      disponibles.length,
    );
    if (maximo === 0) continue;

    const nodoSeleccion = red.nodo();
    for (let k = 1; k <= maximo; k++) red.arista(origen, nodoSeleccion, 1, k);

    const nodoGrupo = new Map<number, number>();
    for (const i of disponibles) {
      const g = grupoDe[i];
      let nodo = nodoGrupo.get(g);
      if (nodo === undefined) {
        nodo = red.nodo();
        nodoGrupo.set(g, nodo);
        red.arista(nodoSeleccion, nodo, 1, 0);
      }
      aristasAsignacion.push({
        arista: red.arista(nodo, nodoHorario[i], 1, 0),
        seleccion: s.id,
        horario: horarios[i].id,
      });
    }
  }

  red.flujoMaximoCostoMinimo(origen, destino);

  const asignaciones = aristasAsignacion
    .filter((a) => red.flujo(a.arista) > 0)
    .map((a) => ({ idSeleccion: a.seleccion, idHorario: a.horario }));

  const cubiertos = new Map<string, number>();
  for (const a of asignaciones)
    cubiertos.set(a.idHorario, (cubiertos.get(a.idHorario) ?? 0) + 1);

  let cuposTotales = 0;
  const sinCubrir: ResultadoAsignacion["sinCubrir"] = [];
  for (const h of horarios) {
    const cupos = Math.max(0, Math.floor(h.cantAyudantes));
    cuposTotales += cupos;
    const faltan = cupos - (cubiertos.get(h.id) ?? 0);
    if (faltan > 0) sinCubrir.push({ idHorario: h.id, faltan });
  }

  return {
    asignaciones,
    cuposCubiertos: asignaciones.length,
    cuposTotales,
    sinCubrir,
  };
}

/** Dos horarios chocan si son el mismo día y sus intervalos se cruzan. */
export function chocan(a: HorarioEntrada, b: HorarioEntrada): boolean {
  return (
    a.dia === b.dia &&
    minutos(a.horaInicio) < minutos(b.horaTermino) &&
    minutos(b.horaInicio) < minutos(a.horaTermino)
  );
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

/** Red de flujo con costos; aristas en arreglos paralelos (i ^ 1 es la inversa). */
class Red {
  private destinoArista: number[] = [];
  private capacidad: number[] = [];
  private costo: number[] = [];
  private salientes: number[][] = [];

  nodo(): number {
    this.salientes.push([]);
    return this.salientes.length - 1;
  }

  arista(
    desde: number,
    hasta: number,
    capacidad: number,
    costo: number,
  ): number {
    const id = this.destinoArista.length;
    this.destinoArista.push(hasta, desde);
    this.capacidad.push(capacidad, 0);
    this.costo.push(costo, -costo);
    this.salientes[desde].push(id);
    this.salientes[hasta].push(id + 1);
    return id;
  }

  /** Flujo que pasa por una arista: la capacidad acumulada en su inversa. */
  flujo(arista: number): number {
    return this.capacidad[arista ^ 1];
  }

  /**
   * Caminos más cortos sucesivos (Bellman-Ford con cola, por los costos
   * negativos de las aristas inversas) hasta que no quede camino.
   */
  flujoMaximoCostoMinimo(origen: number, destino: number): void {
    const n = this.salientes.length;
    for (;;) {
      const distancia = new Array<number>(n).fill(Infinity);
      const llegada = new Array<number>(n).fill(-1);
      const enCola = new Array<boolean>(n).fill(false);
      distancia[origen] = 0;
      const cola = [origen];
      enCola[origen] = true;
      for (let c = 0; c < cola.length; c++) {
        const u = cola[c];
        enCola[u] = false;
        for (const e of this.salientes[u]) {
          if (this.capacidad[e] <= 0) continue;
          const v = this.destinoArista[e];
          const d = distancia[u] + this.costo[e];
          if (d < distancia[v]) {
            distancia[v] = d;
            llegada[v] = e;
            if (!enCola[v]) {
              enCola[v] = true;
              cola.push(v);
            }
          }
        }
      }
      if (distancia[destino] === Infinity) return;

      let paso = Infinity;
      for (
        let v = destino;
        v !== origen;
        v = this.destinoArista[llegada[v] ^ 1]
      ) {
        paso = Math.min(paso, this.capacidad[llegada[v]]);
      }
      for (
        let v = destino;
        v !== origen;
        v = this.destinoArista[llegada[v] ^ 1]
      ) {
        this.capacidad[llegada[v]] -= paso;
        this.capacidad[llegada[v] ^ 1] += paso;
      }
    }
  }
}
