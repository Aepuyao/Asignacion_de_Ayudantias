import { describe, expect, it } from "vitest";
import {
  asignar,
  chocan,
  type HorarioEntrada,
  type ResultadoAsignacion,
  type SeleccionEntrada,
} from "./algoritmo";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function horario(
  id: string,
  dia: number,
  horaInicio: string,
  horaTermino: string,
  cantAyudantes = 1,
): HorarioEntrada {
  return { id, dia, horaInicio, horaTermino, cantAyudantes };
}

function seleccion(
  id: string,
  horarios: string[],
  cantAyudantias = 1,
): SeleccionEntrada {
  return { id, horarios, cantAyudantias };
}

/** Horarios de cada selección, ordenados, para comparar fácilmente. */
function porSeleccion(r: ResultadoAsignacion): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of r.asignaciones) (out[a.idSeleccion] ??= []).push(a.idHorario);
  for (const k in out) out[k].sort();
  return out;
}

/** Verifica todas las reglas; devuelve la carga de cada selección. */
function verificarValida(
  horarios: HorarioEntrada[],
  selecciones: SeleccionEntrada[],
  r: ResultadoAsignacion,
): Map<string, number> {
  const h = new Map(horarios.map((x) => [x.id, x]));
  const s = new Map(selecciones.map((x) => [x.id, x]));
  const porHorario = new Map<string, number>();
  const asignados = new Map<string, HorarioEntrada[]>();
  const pares = new Set<string>();

  for (const a of r.asignaciones) {
    const par = `${a.idSeleccion}|${a.idHorario}`;
    expect(pares.has(par), `par repetido ${par}`).toBe(false);
    pares.add(par);

    const sel = s.get(a.idSeleccion)!;
    const hor = h.get(a.idHorario)!;
    expect(sel.horarios, "respeta la disponibilidad").toContain(a.idHorario);

    porHorario.set(hor.id, (porHorario.get(hor.id) ?? 0) + 1);
    const lista = asignados.get(sel.id) ?? [];
    for (const otro of lista)
      expect(chocan(otro, hor), `choque en ${sel.id}`).toBe(false);
    lista.push(hor);
    asignados.set(sel.id, lista);
  }

  for (const [id, n] of porHorario)
    expect(n).toBeLessThanOrEqual(h.get(id)!.cantAyudantes);
  const carga = new Map<string, number>();
  for (const [id, lista] of asignados) {
    expect(lista.length).toBeLessThanOrEqual(s.get(id)!.cantAyudantias);
    carga.set(id, lista.length);
  }

  expect(r.cuposCubiertos).toBe(r.asignaciones.length);
  const totales = horarios.reduce(
    (t, x) => t + Math.max(0, x.cantAyudantes),
    0,
  );
  expect(r.cuposTotales).toBe(totales);
  const faltan = r.sinCubrir.reduce((t, x) => t + x.faltan, 0);
  expect(r.cuposCubiertos + faltan).toBe(totales);
  return carga;
}

/** Costo de desequilibrio: la k-ésima ayudantía de una persona cuesta k. */
function costoCarga(carga: Map<string, number>): number {
  let total = 0;
  for (const k of carga.values()) total += (k * (k + 1)) / 2;
  return total;
}

/** Búsqueda exhaustiva: mejor cobertura y, con ella, el menor costo de carga. */
function optimoExhaustivo(
  horarios: HorarioEntrada[],
  selecciones: SeleccionEntrada[],
) {
  const pares = selecciones.flatMap((s) =>
    [...new Set(s.horarios)].map((idH) => ({
      s,
      h: horarios.find((x) => x.id === idH)!,
    })),
  );
  const usoHorario = new Map<string, number>();
  const tomados = new Map<string, HorarioEntrada[]>();
  let mejor = { cobertura: -1, costo: Infinity };

  const recorrer = (i: number, cobertura: number) => {
    if (i === pares.length) {
      let costo = 0;
      for (const l of tomados.values())
        costo += (l.length * (l.length + 1)) / 2;
      if (
        cobertura > mejor.cobertura ||
        (cobertura === mejor.cobertura && costo < mejor.costo)
      ) {
        mejor = { cobertura, costo };
      }
      return;
    }
    recorrer(i + 1, cobertura);
    const { s, h } = pares[i];
    const lista = tomados.get(s.id) ?? [];
    const uso = usoHorario.get(h.id) ?? 0;
    if (
      uso < h.cantAyudantes &&
      lista.length < s.cantAyudantias &&
      lista.every((o) => !chocan(o, h))
    ) {
      usoHorario.set(h.id, uso + 1);
      tomados.set(s.id, [...lista, h]);
      recorrer(i + 1, cobertura + 1);
      usoHorario.set(h.id, uso);
      tomados.set(s.id, lista);
    }
  };
  recorrer(0, 0);
  return mejor;
}

/**
 * Referencia independiente: flujo máximo de costo mínimo (caminos más cortos
 * sucesivos con Bellman-Ford) sobre la misma red, donde el k-ésimo horario de
 * una persona cuesta k. Devuelve la cobertura y el costo de carga óptimos.
 */
function optimoCostoMinimo(
  horarios: HorarioEntrada[],
  selecciones: SeleccionEntrada[],
) {
  const destino: number[] = [];
  const cap: number[] = [];
  const costo: number[] = [];
  const sal: number[][] = [];
  const nodo = () => sal.push([]) - 1;
  const arista = (a: number, b: number, c: number, w: number) => {
    sal[a].push(destino.length);
    destino.push(b);
    cap.push(c);
    costo.push(w);
    sal[b].push(destino.length);
    destino.push(a);
    cap.push(0);
    costo.push(-w);
  };

  const o = nodo();
  const t = nodo();
  const nh = new Map(horarios.map((h) => [h.id, nodo()]));
  for (const h of horarios) arista(nh.get(h.id)!, t, h.cantAyudantes, 0);
  for (const s of selecciones) {
    const disp = [...new Set(s.horarios)].map((id) =>
      horarios.find((h) => h.id === id)!,
    );
    const ns = nodo();
    for (let k = 1; k <= Math.min(s.cantAyudantias, disp.length); k++)
      arista(o, ns, 1, k);
    // Un nodo por componente de choque (mismo agrupamiento encadenado).
    const ordenados = [...disp].sort(
      (a, b) => a.dia - b.dia || a.horaInicio.localeCompare(b.horaInicio),
    );
    const grupoDe = new Map<string, number>();
    let grupo = -1;
    for (const h of ordenados) {
      const previo = horarios
        .filter((x) => grupoDe.has(x.id) && chocanEncadenado(x, h, horarios))
        .map((x) => grupoDe.get(x.id)!)[0];
      if (previo === undefined) {
        grupo = nodo();
        arista(ns, grupo, 1, 0);
        grupoDe.set(h.id, grupo);
      } else grupoDe.set(h.id, previo);
    }
    for (const h of disp) arista(grupoDe.get(h.id)!, nh.get(h.id)!, 1, 0);
  }

  let cobertura = 0;
  let total = 0;
  for (;;) {
    const d = new Array(sal.length).fill(Infinity);
    const llegada = new Array(sal.length).fill(-1);
    d[o] = 0;
    for (let cambio = true; cambio;) {
      cambio = false;
      for (let u = 0; u < sal.length; u++)
        if (d[u] < Infinity)
          for (const e of sal[u])
            if (cap[e] > 0 && d[u] + costo[e] < d[destino[e]]) {
              d[destino[e]] = d[u] + costo[e];
              llegada[destino[e]] = e;
              cambio = true;
            }
    }
    if (d[t] === Infinity) return { cobertura, costo: total };
    for (let v = t; v !== o; v = destino[llegada[v] ^ 1]) {
      cap[llegada[v]]--;
      cap[llegada[v] ^ 1]++;
    }
    cobertura++;
    total += d[t];
  }
}

/**
 * Si a y b quedan en el mismo grupo de choque: mismo día y unidos por una
 * cadena de horarios que se solapan.
 */
function chocanEncadenado(
  a: HorarioEntrada,
  b: HorarioEntrada,
  horarios: HorarioEntrada[],
): boolean {
  if (a.dia !== b.dia) return false;
  const delDia = horarios.filter((h) => h.dia === a.dia);
  const vistos = new Set([a.id]);
  const pila = [a];
  while (pila.length) {
    const x = pila.pop()!;
    if (x.id === b.id) return true;
    for (const y of delDia)
      if (!vistos.has(y.id) && chocan(x, y)) {
        vistos.add(y.id);
        pila.push(y);
      }
  }
  return false;
}

/** Generador pseudoaleatorio con semilla, para que las pruebas se repitan. */
function aleatorio(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BLOQUES = [
  ["08:15", "09:25"],
  ["09:40", "10:50"],
  ["11:05", "12:15"],
  ["14:00", "15:10"],
] as const;

// ---------------------------------------------------------------------------
// Casos
// ---------------------------------------------------------------------------

describe("asignar", () => {
  it("cubre todos los cupos cuando hay disponibilidad suficiente", () => {
    const horarios = [
      horario("lun", 1, "08:15", "09:25"),
      horario("mar", 2, "08:15", "09:25"),
    ];
    const selecciones = [seleccion("ana", ["lun"]), seleccion("beto", ["mar"])];
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(porSeleccion(r)).toEqual({ ana: ["lun"], beto: ["mar"] });
    expect(r.sinCubrir).toEqual([]);
  });

  it("informa los cupos sin cubrir cuando no hay solución completa", () => {
    const horarios = [
      horario("lun", 1, "08:15", "09:25", 2),
      horario("mar", 2, "08:15", "09:25"),
      horario("mie", 3, "08:15", "09:25"),
    ];
    const selecciones = [
      seleccion("ana", ["lun", "mar"]),
      seleccion("beto", ["lun"]),
    ];
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(r.cuposCubiertos).toBe(2);
    expect(r.cuposTotales).toBe(4);
    expect(r.sinCubrir.reduce((t, x) => t + x.faltan, 0)).toBe(2);
    expect(r.sinCubrir.find((x) => x.idHorario === "mie")).toEqual({
      idHorario: "mie",
      faltan: 1,
    });
  });

  it("entrega más de un horario a un ayudante cuando es necesario", () => {
    const horarios = [
      horario("lun", 1, "08:15", "09:25"),
      horario("mar", 2, "08:15", "09:25"),
      horario("mie", 3, "08:15", "09:25"),
    ];
    const selecciones = [seleccion("ana", ["lun", "mar", "mie"], 3)];
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(porSeleccion(r)).toEqual({ ana: ["lun", "mar", "mie"] });
  });

  it("no entrega horarios extra si otra persona puede cubrirlos", () => {
    const horarios = [
      horario("lun", 1, "08:15", "09:25"),
      horario("mar", 2, "08:15", "09:25"),
      horario("mie", 3, "08:15", "09:25"),
    ];
    const selecciones = [
      seleccion("ana", ["lun", "mar", "mie"], 3),
      seleccion("beto", ["mar"]),
      seleccion("carla", ["mie"]),
    ];
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(porSeleccion(r)).toEqual({
      ana: ["lun"],
      beto: ["mar"],
      carla: ["mie"],
    });
  });

  it("reparte la carga de forma equilibrada sin perder cobertura", () => {
    const horarios = ["lun", "mar", "mie", "jue"].map((id, i) =>
      horario(id, i + 1, "08:15", "09:25"),
    );
    const todos = horarios.map((h) => h.id);
    const selecciones = [
      seleccion("ana", todos, 4),
      seleccion("beto", todos, 4),
    ];
    const r = asignar(horarios, selecciones);
    const carga = verificarValida(horarios, selecciones, r);
    expect(r.cuposCubiertos).toBe(4);
    expect([...carga.values()]).toEqual([2, 2]);
  });

  it("respeta el máximo de horarios por ayudante", () => {
    const horarios = [
      horario("lun", 1, "08:15", "09:25"),
      horario("mar", 2, "08:15", "09:25"),
    ];
    const selecciones = [seleccion("ana", ["lun", "mar"], 1)];
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(r.cuposCubiertos).toBe(1);
  });

  it("no se deja engañar por una elección codiciosa", () => {
    // Si ana toma "lun", beto se queda sin horario. Lo óptimo es ana en "mar".
    const horarios = [
      horario("lun", 1, "08:15", "09:25"),
      horario("mar", 2, "08:15", "09:25"),
    ];
    const selecciones = [
      seleccion("ana", ["lun", "mar"]),
      seleccion("beto", ["lun"]),
    ];
    const r = asignar(horarios, selecciones);
    expect(porSeleccion(r)).toEqual({ ana: ["mar"], beto: ["lun"] });
  });

  it("llena horarios con varios cupos", () => {
    const horarios = [horario("lun", 1, "08:15", "09:25", 2)];
    const selecciones = ["ana", "beto", "carla"].map((id) =>
      seleccion(id, ["lun"]),
    );
    const r = asignar(horarios, selecciones);
    verificarValida(horarios, selecciones, r);
    expect(r.cuposCubiertos).toBe(2);
    expect(r.sinCubrir).toEqual([]);
  });

  describe("choques de horario", () => {
    it("no asigna dos horarios del mismo bloque a la misma persona", () => {
      const horarios = [
        horario("p1", 4, "14:00", "15:10"),
        horario("p2", 4, "14:00", "15:10"),
      ];
      const selecciones = [seleccion("ana", ["p1", "p2"], 2)];
      const r = asignar(horarios, selecciones);
      verificarValida(horarios, selecciones, r);
      expect(r.cuposCubiertos).toBe(1);
    });

    it("no asigna horarios que se solapan parcialmente", () => {
      const horarios = [
        horario("a", 1, "09:00", "10:30"),
        horario("b", 1, "10:00", "11:00"),
      ];
      const selecciones = [seleccion("ana", ["a", "b"], 2)];
      expect(asignar(horarios, selecciones).cuposCubiertos).toBe(1);
    });

    it("permite horarios consecutivos y el mismo bloque en días distintos", () => {
      const horarios = [
        horario("a", 1, "09:00", "10:30"),
        horario("b", 1, "10:30", "12:00"),
        horario("c", 2, "09:00", "10:30"),
      ];
      const selecciones = [seleccion("ana", ["a", "b", "c"], 3)];
      expect(asignar(horarios, selecciones).cuposCubiertos).toBe(3);
    });

    it("usa a otra persona para el horario que choca", () => {
      const horarios = [
        horario("p1", 4, "14:00", "15:10"),
        horario("p2", 4, "14:00", "15:10"),
      ];
      const selecciones = [
        seleccion("ana", ["p1", "p2"], 2),
        seleccion("beto", ["p1"]),
      ];
      const r = asignar(horarios, selecciones);
      verificarValida(horarios, selecciones, r);
      expect(porSeleccion(r)).toEqual({ ana: ["p2"], beto: ["p1"] });
    });
  });

  describe("sin disponibilidad o datos incompletos", () => {
    it("devuelve todo sin cubrir si nadie marcó horarios", () => {
      const horarios = [
        horario("lun", 1, "08:15", "09:25"),
        horario("mar", 2, "08:15", "09:25", 2),
      ];
      const selecciones = [seleccion("ana", []), seleccion("beto", [])];
      const r = asignar(horarios, selecciones);
      expect(r.asignaciones).toEqual([]);
      expect(r.sinCubrir).toEqual([
        { idHorario: "lun", faltan: 1 },
        { idHorario: "mar", faltan: 2 },
      ]);
    });

    it("funciona sin horarios ni selecciones", () => {
      expect(asignar([], [])).toEqual({
        asignaciones: [],
        cuposCubiertos: 0,
        cuposTotales: 0,
        sinCubrir: [],
      });
    });

    it("ignora horarios desconocidos, repetidos y máximos en cero", () => {
      const horarios = [horario("lun", 1, "08:15", "09:25", 2)];
      const selecciones = [
        seleccion("ana", ["lun", "lun", "no-existe"], 5),
        seleccion("beto", ["lun"], 0),
      ];
      const r = asignar(horarios, selecciones);
      expect(porSeleccion(r)).toEqual({ ana: ["lun"] });
    });

    it("acepta horas con segundos, como las entrega Postgres", () => {
      const horarios = [horario("lun", 1, "08:15:00", "09:25:00")];
      expect(
        asignar(horarios, [seleccion("ana", ["lun"])]).cuposCubiertos,
      ).toBe(1);
    });

    it("rechaza ids repetidos y horas no válidas", () => {
      const h = horario("lun", 1, "08:15", "09:25");
      expect(() => asignar([h, h], [])).toThrow(/repetido/);
      expect(() =>
        asignar([], [seleccion("a", []), seleccion("a", [])]),
      ).toThrow(/repetido/);
      expect(() => asignar([horario("x", 1, "8h", "9h")], [])).toThrow(
        /Hora no válida/,
      );
    });
  });

  it("da siempre el mismo resultado para la misma entrada", () => {
    const horarios = BLOQUES.map(([i, t], n) => horario(`h${n}`, 1, i, t, 2));
    const selecciones = ["a", "b", "c", "d"].map((id) =>
      seleccion(id, ["h0", "h1", "h2", "h3"], 2),
    );
    expect(asignar(horarios, selecciones)).toEqual(
      asignar(horarios, selecciones),
    );
  });

  it("coincide con la búsqueda exhaustiva en 300 casos pequeños al azar", () => {
    for (let semilla = 1; semilla <= 300; semilla++) {
      const rnd = aleatorio(semilla);
      const horarios: HorarioEntrada[] = [];
      for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) {
        // Pocos días y bloques para forzar choques.
        const [ini, fin] = BLOQUES[Math.floor(rnd() * 2)];
        horarios.push(
          horario(
            `h${i}`,
            1 + Math.floor(rnd() * 2),
            ini,
            fin,
            1 + Math.floor(rnd() * 2),
          ),
        );
      }
      const selecciones: SeleccionEntrada[] = [];
      for (let i = 0; i < 1 + Math.floor(rnd() * 3); i++) {
        const disp = horarios.filter(() => rnd() < 0.6).map((h) => h.id);
        selecciones.push(seleccion(`s${i}`, disp, 1 + Math.floor(rnd() * 3)));
      }

      const r = asignar(horarios, selecciones);
      const carga = verificarValida(horarios, selecciones, r);
      const optimo = optimoExhaustivo(horarios, selecciones);
      expect(r.cuposCubiertos, `cobertura, semilla ${semilla}`).toBe(
        optimo.cobertura,
      );
      expect(costoCarga(carga), `equilibrio, semilla ${semilla}`).toBe(
        optimo.costo,
      );
    }
  });

  it("coincide con el flujo de costo mínimo en 100 casos medianos al azar", () => {
    for (let semilla = 1; semilla <= 100; semilla++) {
      const rnd = aleatorio(10_000 + semilla);
      const horarios: HorarioEntrada[] = [];
      for (let i = 0; i < 4 + Math.floor(rnd() * 20); i++) {
        const [ini, fin] = BLOQUES[Math.floor(rnd() * BLOQUES.length)];
        horarios.push(
          horario(
            `h${i}`,
            1 + Math.floor(rnd() * 3),
            ini,
            fin,
            1 + Math.floor(rnd() * 3),
          ),
        );
      }
      // A veces un bloque que cruza a otros, para probar grupos encadenados.
      if (rnd() < 0.3) horarios.push(horario("cruce", 1, "09:00", "11:30", 2));
      const selecciones: SeleccionEntrada[] = [];
      for (let i = 0; i < 3 + Math.floor(rnd() * 25); i++) {
        const disp = horarios.filter(() => rnd() < 0.3).map((h) => h.id);
        selecciones.push(seleccion(`s${i}`, disp, 1 + Math.floor(rnd() * 3)));
      }

      const r = asignar(horarios, selecciones);
      const carga = verificarValida(horarios, selecciones, r);
      const optimo = optimoCostoMinimo(horarios, selecciones);
      expect(r.cuposCubiertos, `cobertura, semilla ${semilla}`).toBe(
        optimo.cobertura,
      );
      expect(costoCarga(carga), `equilibrio, semilla ${semilla}`).toBe(
        optimo.costo,
      );
    }
  });

  it("resuelve 1000 ayudantes rápido, para recalcular con cada envío", () => {
    // 6 días × 4 bloques × 8 paralelos = 192 horarios.
    const rnd = aleatorio(7);
    const horarios: HorarioEntrada[] = [];
    for (let dia = 1; dia <= 6; dia++)
      for (const [ini, fin] of BLOQUES)
        for (let p = 1; p <= 8; p++)
          horarios.push(horario(`d${dia}-${ini}-p${p}`, dia, ini, fin, 0));
    const selecciones = Array.from({ length: 1000 }, (_, i) =>
      seleccion(
        `s${i}`,
        horarios.filter(() => rnd() < 0.35).map((h) => h.id),
        1 + Math.floor(rnd() * 3),
      ),
    );
    // Tantos cupos como capacidades, como en el uso real.
    const capacidades = selecciones.reduce((t, s) => t + s.cantAyudantias, 0);
    for (let k = 0; k < capacidades; k++)
      horarios[k % horarios.length].cantAyudantes++;

    const inicio = performance.now();
    const r = asignar(horarios, selecciones);
    const ms = performance.now() - inicio;

    const carga = verificarValida(horarios, selecciones, r);
    expect(r.cuposCubiertos).toBe(r.cuposTotales);
    // Con cobertura completa, cada persona recibe exactamente su capacidad.
    for (const s of selecciones)
      expect(carga.get(s.id) ?? 0).toBe(s.cantAyudantias);
    expect(ms).toBeLessThan(1000);
  });

  it("resuelve un volumen mayor al esperado en poco tiempo", () => {
    // 6 días × 4 bloques × 5 paralelos = 120 horarios; 400 ayudantes.
    const rnd = aleatorio(2026);
    const horarios: HorarioEntrada[] = [];
    for (let dia = 1; dia <= 6; dia++)
      for (const [ini, fin] of BLOQUES)
        for (let p = 1; p <= 5; p++)
          horarios.push(
            horario(
              `d${dia}-${ini}-p${p}`,
              dia,
              ini,
              fin,
              1 + Math.floor(rnd() * 3),
            ),
          );
    const selecciones = Array.from({ length: 400 }, (_, i) =>
      seleccion(
        `s${i}`,
        horarios.filter(() => rnd() < 0.3).map((h) => h.id),
        1 + Math.floor(rnd() * 3),
      ),
    );

    const inicio = performance.now();
    const r = asignar(horarios, selecciones);
    const ms = performance.now() - inicio;

    verificarValida(horarios, selecciones, r);
    // Con tanta disponibilidad, todos los cupos deben quedar cubiertos.
    expect(r.cuposCubiertos).toBe(r.cuposTotales);
    expect(ms).toBeLessThan(5000);
  });
});

describe("asignar con asignaciones fijas", () => {
  const horarios = [
    horario("lun-a", 1, "08:15", "09:25"),
    horario("lun-b", 1, "08:15", "09:25"),
    horario("mar", 2, "08:15", "09:25", 2),
  ];

  it("no toca las fijas y solo devuelve las nuevas", () => {
    const r = asignar(
      horarios,
      [
        seleccion("ana", ["lun-a", "mar"]),
        seleccion("beto", ["lun-a", "lun-b", "mar"]),
      ],
      [{ idSeleccion: "ana", idHorario: "lun-a" }],
    );
    // Ana ya tiene su único cupo (máximo 1): no recibe más.
    expect(r.asignaciones.some((a) => a.idSeleccion === "ana")).toBe(false);
    // lun-a ya está lleno: Beto no va ahí.
    expect(r.asignaciones.some((a) => a.idHorario === "lun-a")).toBe(false);
    expect(r.asignaciones).toHaveLength(1);
  });

  it("la cobertura incluye las fijas", () => {
    const r = asignar(
      horarios,
      [seleccion("ana", ["mar"], 2), seleccion("beto", ["lun-b"])],
      [{ idSeleccion: "ana", idHorario: "lun-a" }],
    );
    expect(r.cuposTotales).toBe(4);
    expect(r.cuposCubiertos).toBe(3); // lun-a (fija), lun-b y un cupo de mar
    expect(r.sinCubrir).toEqual([{ idHorario: "mar", faltan: 1 }]);
  });

  it("no asigna a la persona un horario que choca con su fija", () => {
    const r = asignar(
      horarios,
      [seleccion("ana", ["lun-a", "lun-b"], 2)],
      [{ idSeleccion: "ana", idHorario: "lun-a" }],
    );
    expect(r.asignaciones).toEqual([]);
  });

  it("descuenta las fijas del máximo de la persona", () => {
    const r = asignar(
      horarios,
      [seleccion("ana", ["lun-a", "mar"], 2)],
      [{ idSeleccion: "ana", idHorario: "lun-a" }],
    );
    expect(r.asignaciones).toEqual([{ idSeleccion: "ana", idHorario: "mar" }]);
  });

  it("una fija fuera de la disponibilidad se respeta igual", () => {
    // El encargado puede asignar a mano aunque la persona no marcó el bloque.
    const r = asignar(
      horarios,
      [seleccion("ana", [])],
      [{ idSeleccion: "ana", idHorario: "mar" }],
    );
    expect(r.cuposCubiertos).toBe(1);
  });

  it("rechaza fijas con ids desconocidos", () => {
    expect(() =>
      asignar(
        horarios,
        [seleccion("ana", [])],
        [{ idSeleccion: "ana", idHorario: "x" }],
      ),
    ).toThrow();
    expect(() =>
      asignar(horarios, [], [{ idSeleccion: "x", idHorario: "mar" }]),
    ).toThrow();
  });
});
