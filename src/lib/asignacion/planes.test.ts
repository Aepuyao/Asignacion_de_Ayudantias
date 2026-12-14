import { describe, expect, it } from "vitest";
import {
  asignarIncremental,
  chocan,
  type Asignacion,
  type BloquePropuesto,
  type EntradaAsignacion,
  type HorarioEntrada,
} from "./algoritmo";
import {
  planesCompletos,
  type Destino,
  type PlanCompleto,
  type TipoPlan,
} from "./planes";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const BLOQUES = [
  ["08:15", "09:25"],
  ["09:40", "10:50"],
  ["11:05", "12:15"],
  ["14:00", "15:10"],
  // Se solapa con el primero.
  ["08:45", "09:30"],
] as const;

function horario(
  id: string,
  dia: number,
  bloque: number,
  cantAyudantes = 1,
): HorarioEntrada {
  const [horaInicio, horaTermino] = BLOQUES[bloque];
  return {
    id,
    idBloque: `${dia}-${bloque}`,
    dia,
    horaInicio,
    horaTermino,
    cantAyudantes,
  };
}

/**
 * Lo que hacen aplicar_plan y heredar_disponibilidad en la base de datos:
 * mueve los cupos y crea un horario por bloque propuesto, disponible para
 * quienes lo marcaron. Las previas se mantienen.
 */
function aplicarTraslados(
  entrada: EntradaAsignacion,
  bloques: readonly BloquePropuesto[],
  plan: PlanCompleto,
): EntradaAsignacion {
  const horarios = entrada.horarios.map((h) => ({ ...h }));
  const selecciones = entrada.selecciones.map((s) => ({
    ...s,
    horarios: [...s.horarios],
  }));
  for (const t of plan.traslados) {
    horarios.find((h) => h.id === t.desde)!.cantAyudantes -= t.cupos;
    if ("idHorario" in t.hacia) {
      const id = t.hacia.idHorario;
      horarios.find((h) => h.id === id)!.cantAyudantes += t.cupos;
      continue;
    }
    const id = `nuevo-${t.hacia.idBloque}`;
    const existente = horarios.find((h) => h.id === id);
    if (existente) {
      existente.cantAyudantes += t.cupos;
      continue;
    }
    const b = bloques.find(
      (x) => x.idBloque === (t.hacia as { idBloque: string }).idBloque,
    )!;
    horarios.push({
      id,
      idBloque: b.idBloque,
      dia: b.dia,
      horaInicio: b.horaInicio,
      horaTermino: b.horaTermino,
      cantAyudantes: t.cupos,
    });
    for (const s of selecciones)
      if (b.selecciones.includes(s.id)) s.horarios.push(id);
  }
  return {
    ...entrada,
    horarios,
    selecciones,
    previas: asignarIncremental(entrada).asignaciones,
  };
}

function propuesto(
  dia: number,
  bloque: number,
  selecciones: string[],
): BloquePropuesto {
  const [horaInicio, horaTermino] = BLOQUES[bloque];
  return {
    idBloque: `${dia}-${bloque}`,
    dia,
    horaInicio,
    horaTermino,
    selecciones,
  };
}

const clave = (d: Destino) =>
  "idHorario" in d ? `h:${d.idHorario}` : `b:${d.idBloque}`;

/**
 * Aplica el plan y verifica que sea válido: el total de cupos se mantiene,
 * nadie pierde ayudantías, cada uno recibe solo lo que marcó y sin choques,
 * ningún punto pasa sus cupos y la cobertura es la que dice el plan.
 */
function verificarPlan(
  entrada: EntradaAsignacion,
  propuestos: BloquePropuesto[],
  plan: PlanCompleto,
): void {
  const { horarios, selecciones } = entrada;
  const cupos = new Map<string, number>(
    horarios.map((h) => [`h:${h.id}`, h.cantAyudantes]),
  );
  for (const t of plan.traslados) {
    expect(t.cupos).toBeGreaterThan(0);
    cupos.set(`h:${t.desde}`, cupos.get(`h:${t.desde}`)! - t.cupos);
    cupos.set(clave(t.hacia), (cupos.get(clave(t.hacia)) ?? 0) + t.cupos);
    if (plan.tipo === "predefinidos") expect("idHorario" in t.hacia).toBe(true);
    if (plan.tipo === "propuestos") expect("idBloque" in t.hacia).toBe(true);
  }
  if (plan.tipo === "mixtos") {
    expect(plan.traslados.some((t) => "idHorario" in t.hacia)).toBe(true);
    expect(plan.traslados.some((t) => "idBloque" in t.hacia)).toBe(true);
  }
  const total = (m: Map<string, number>) =>
    [...m.values()].reduce((a, b) => a + b, 0);
  expect(total(cupos)).toBe(horarios.reduce((a, h) => a + h.cantAyudantes, 0));
  for (const c of cupos.values()) expect(c).toBeGreaterThanOrEqual(0);

  const antes = asignarIncremental(entrada).asignaciones;
  const tiene = new Map<string, string[]>(
    selecciones.map((s) => [
      s.id,
      antes
        .filter((a) => a.idSeleccion === s.id)
        .map((a) => `h:${a.idHorario}`),
    ]),
  );
  for (const m of plan.movimientos) {
    const lista = tiene.get(m.idSeleccion)!;
    if (m.desde !== null) {
      const i = lista.indexOf(`h:${m.desde}`);
      expect(i).toBeGreaterThanOrEqual(0);
      lista.splice(i, 1);
    }
    expect(lista).not.toContain(clave(m.hacia));
    lista.push(clave(m.hacia));
  }

  const franja = new Map<
    string,
    { dia: number; horaInicio: string; horaTermino: string }
  >([
    ...horarios.map((h) => [`h:${h.id}`, h] as const),
    ...propuestos.map((b) => [`b:${b.idBloque}`, b] as const),
  ]);
  const ocupados = new Map<string, number>();
  for (const s of selecciones) {
    const lista = tiene.get(s.id)!;
    const previas = antes.filter((a) => a.idSeleccion === s.id).length;
    expect(lista.length).toBeGreaterThanOrEqual(previas); // nadie pierde
    expect(lista.length).toBeLessThanOrEqual(s.cantAyudantias);
    const marcados = new Set([
      ...s.horarios.map((h) => `h:${h}`),
      ...propuestos
        .filter((b) => b.selecciones.includes(s.id))
        .map((b) => `b:${b.idBloque}`),
    ]);
    for (const p of lista) {
      expect(marcados.has(p)).toBe(true);
      ocupados.set(p, (ocupados.get(p) ?? 0) + 1);
    }
    for (let i = 0; i < lista.length; i++)
      for (let j = i + 1; j < lista.length; j++)
        expect(chocan(franja.get(lista[i])!, franja.get(lista[j])!)).toBe(
          false,
        );
  }
  let cubiertos = 0;
  for (const [p, n] of ocupados) {
    expect(n).toBeLessThanOrEqual(cupos.get(p) ?? 0);
    cubiertos += n;
  }
  expect(cubiertos).toBe(plan.cobertura.cuposCubiertos);
  expect(plan.faltan).toBe(plan.cobertura.cuposTotales - cubiertos);
}

// ---------------------------------------------------------------------------
// Casos puntuales
// ---------------------------------------------------------------------------

describe("planesCompletos", () => {
  it("no propone nada si la asignación está completa", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0)],
      selecciones: [{ id: "ana", cantAyudantias: 1, horarios: ["lun"] }],
    };
    expect(planesCompletos(entrada)).toEqual([]);
  });

  it("traslada el cupo a un horario predefinido con gente disponible", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
      ],
    };
    const [plan, ...resto] = planesCompletos(entrada, {
      tipos: ["predefinidos"],
    });
    expect(resto).toEqual([]);
    expect(plan.traslados).toEqual([
      { desde: "lun", hacia: { idHorario: "mar" }, cupos: 1 },
    ]);
    expect(plan.movimientos).toHaveLength(1);
    expect(plan.movimientos[0]).toMatchObject({
      desde: null,
      hacia: { idHorario: "mar" },
    });
    expect(plan.faltan).toBe(0);
    verificarPlan(entrada, [], plan);
  });

  it("traslada a un bloque propuesto y mueve a quien hace falta", () => {
    // Ana tiene mar; Beto solo puede mar. Si Ana pasa al bloque propuesto del
    // jueves, Beto toma mar: el cupo de lun pasa al jueves.
    const entrada = {
      horarios: [horario("lun", 1, 0), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
      ],
      previas: [{ idSeleccion: "ana", idHorario: "mar" }],
    };
    const bloques = [propuesto(4, 0, ["ana"])];
    const planes = planesCompletos(entrada, {
      bloquesPropuestos: bloques,
      tipos: ["propuestos"],
    });
    expect(planes).toHaveLength(1);
    expect(planes[0].traslados).toEqual([
      { desde: "lun", hacia: { idBloque: "4-0" }, cupos: 1 },
    ]);
    expect(planes[0].movimientos).toEqual(
      expect.arrayContaining([
        { idSeleccion: "ana", desde: "mar", hacia: { idBloque: "4-0" } },
        { idSeleccion: "beto", desde: null, hacia: { idHorario: "mar" } },
      ]),
    );
    verificarPlan(entrada, bloques, planes[0]);
  });

  it("un plan mixto usa un horario y un bloque propuesto", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0, 2), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
        { id: "caro", cantAyudantias: 1, horarios: [] },
      ],
    };
    const bloques = [propuesto(4, 1, ["caro"])];
    const planes = planesCompletos(entrada, { bloquesPropuestos: bloques });
    expect(planes.map((p) => p.tipo)).toEqual([
      "predefinidos",
      "propuestos",
      "mixtos",
    ]);
    const mixto = planes.find((p) => p.tipo === "mixtos")!;
    expect(mixto.faltan).toBe(0);
    for (const p of planes) verificarPlan(entrada, bloques, p);
    // Solo predefinidos o solo propuestos no alcanzan para todo.
    expect(planes.find((p) => p.tipo === "predefinidos")!.faltan).toBe(1);
    expect(planes.find((p) => p.tipo === "propuestos")!.faltan).toBe(1);
  });

  it("sin forma de usar ambas clases no hay plan mixto", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
      ],
    };
    expect(planesCompletos(entrada, { tipos: ["mixtos"] })).toEqual([]);
  });

  it("entrega varios planes distintos en sus destinos", () => {
    const entrada = {
      horarios: [
        horario("lun", 1, 0),
        horario("mar", 2, 0),
        horario("mie", 3, 0),
        horario("jue", 4, 0),
      ],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar", "mie", "jue"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar", "mie", "jue"] },
        { id: "caro", cantAyudantias: 1, horarios: ["mar", "mie", "jue"] },
        { id: "dani", cantAyudantias: 1, horarios: ["mar", "mie", "jue"] },
      ],
    };
    const planes = planesCompletos(entrada, { tipos: ["predefinidos"] });
    expect(planes).toHaveLength(3);
    const destinos = planes.map((p) =>
      p.traslados.map((t) => clave(t.hacia)).join(),
    );
    expect(new Set(destinos).size).toBe(3);
    for (const p of planes) {
      expect(p.faltan).toBe(0);
      verificarPlan(entrada, [], p);
    }
  });

  it("si no alcanza, entrega el mejor plan parcial", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0, 2), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
        { id: "caro", cantAyudantias: 1, horarios: [] },
      ],
    };
    const [plan] = planesCompletos(entrada, { tipos: ["predefinidos"] });
    expect(plan.faltan).toBe(1);
    expect(plan.cobertura).toEqual({ cuposCubiertos: 2, cuposTotales: 3 });
    verificarPlan(entrada, [], plan);
  });

  it("respeta las fijas: ocupan cupo y máximo, y no se trasladan", () => {
    const entrada = {
      horarios: [horario("lun", 1, 0), horario("mar", 2, 0, 2)],
      selecciones: [
        { id: "ana", cantAyudantias: 2, horarios: ["lun", "mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
        { id: "caro", cantAyudantias: 1, horarios: ["mar"] },
      ],
      fijas: [{ idSeleccion: "ana", idHorario: "lun" }],
      previas: [{ idSeleccion: "beto", idHorario: "mar" }],
    };
    // mar tiene 2 cupos: Beto y Caro. Ana (fija en lun) puede una más, pero
    // no hay cupo libre: la asignación está completa.
    expect(planesCompletos(entrada)).toEqual([]);
  });

  it("no descarta a quien ya tenía su horario (gana quien llega primero)", () => {
    // Ana tiene mar y solo marcó mar. El plan no puede sacarla para dejarle
    // el lugar a Beto.
    const entrada = {
      horarios: [horario("lun", 1, 0), horario("mar", 2, 0)],
      selecciones: [
        { id: "ana", cantAyudantias: 1, horarios: ["mar"] },
        { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
      ],
      previas: [{ idSeleccion: "ana", idHorario: "mar" }],
    };
    const [plan] = planesCompletos(entrada, { tipos: ["predefinidos"] });
    expect(plan.movimientos).toEqual([
      { idSeleccion: "beto", desde: null, hacia: { idHorario: "mar" } },
    ]);
  });

  // -------------------------------------------------------------------------
  // Búsqueda exhaustiva
  // -------------------------------------------------------------------------

  it("logra la mejor cobertura posible de cada tipo (300 casos al azar)", () => {
    let semilla = 7;
    const azar = () => {
      semilla = (semilla * 1103515245 + 12345) % 2 ** 31;
      return semilla / 2 ** 31;
    };
    const entero = (n: number) => Math.floor(azar() * n);

    let conPlanes = 0;
    for (let caso = 0; caso < 300; caso++) {
      const ocupadas = new Set<string>();
      const libre = () => {
        for (;;) {
          const dia = 1 + entero(3);
          const bloque = entero(BLOQUES.length);
          if (!ocupadas.has(`${dia}-${bloque}`)) {
            ocupadas.add(`${dia}-${bloque}`);
            return [dia, bloque] as const;
          }
        }
      };
      const horarios = Array.from({ length: 2 + entero(3) }, (_, i) => {
        const [dia, bloque] = libre();
        return horario(`h${i}`, dia, bloque, 1 + entero(2));
      });
      const personas = ["ana", "beto", "caro"].slice(0, 2 + entero(2));
      const selecciones = personas.map((id) => ({
        id,
        cantAyudantias: 1 + entero(2),
        horarios: horarios.filter(() => azar() < 0.4).map((h) => h.id),
      }));
      const bloques = Array.from({ length: entero(3) }, () => {
        const [dia, bloque] = libre();
        return propuesto(
          dia,
          bloque,
          personas.filter(() => azar() < 0.5),
        );
      });
      // Llegan de a uno, como en la aplicación.
      let previas: Asignacion[] = [];
      for (let k = 1; k <= selecciones.length; k++)
        previas = asignarIncremental({
          horarios,
          selecciones: selecciones.slice(0, k),
          previas,
        }).asignaciones;
      const entrada = { horarios, selecciones, previas };

      const actual = asignarIncremental(entrada);
      const planes = planesCompletos(entrada, { bloquesPropuestos: bloques });
      if (actual.sinCubrir.length === 0) {
        expect(planes).toEqual([]);
        continue;
      }
      const mejor = mejorCobertura(entrada, bloques, actual.asignaciones);
      for (const tipo of ["predefinidos", "propuestos", "mixtos"] as const) {
        const deTipo = planes.filter((p) => p.tipo === tipo);
        const esperado = mejor[tipo];
        if (
          esperado === null ||
          (tipo !== "mixtos" && esperado <= actual.cuposCubiertos)
        ) {
          expect(deTipo, `caso ${caso}, ${tipo}`).toEqual([]);
          continue;
        }
        expect(deTipo.length, `caso ${caso}, ${tipo}`).toBeGreaterThan(0);
        for (const plan of deTipo) {
          expect(plan.cobertura.cuposCubiertos, `caso ${caso}, ${tipo}`).toBe(
            esperado,
          );
          verificarPlan(entrada, bloques, plan);
          // Aplicar sus traslados y recalcular en línea logra lo prometido.
          expect(
            asignarIncremental(aplicarTraslados(entrada, bloques, plan))
              .cuposCubiertos,
            `caso ${caso}, ${tipo}, aplicado`,
          ).toBe(plan.cobertura.cuposCubiertos);
        }
        conPlanes++;
      }
    }
    // Que la prueba no pase en vacío.
    expect(conPlanes).toBeGreaterThan(100);
  });

  it("calcula los tres tipos con 1000 postulantes en menos de 1 segundo", () => {
    let semilla = 99;
    const azar = () => {
      semilla = (semilla * 1103515245 + 12345) % 2 ** 31;
      return semilla / 2 ** 31;
    };
    const horarios: HorarioEntrada[] = [];
    for (let dia = 1; dia <= 5; dia++)
      for (let b = 0; b < 8; b++)
        horarios.push({
          id: `h${dia}-${b}`,
          idBloque: `${dia}-${b}`,
          dia,
          horaInicio: `${String(8 + b).padStart(2, "0")}:00`,
          horaTermino: `${String(8 + b).padStart(2, "0")}:50`,
          cantAyudantes: 25,
        });
    const selecciones = Array.from({ length: 1000 }, (_, i) => ({
      id: `s${i}`,
      cantAyudantias: 1,
      // Nadie marca los viernes: esos cupos hay que trasladarlos.
      horarios: horarios
        .filter((h) => h.dia < 5 && azar() < 0.05)
        .map((h) => h.id),
    }));
    const bloquesPropuestos = Array.from({ length: 5 }, (_, d) => ({
      idBloque: `${d + 1}-sabado`,
      dia: d + 1,
      horaInicio: "18:00",
      horaTermino: "18:50",
      selecciones: selecciones.filter(() => azar() < 0.05).map((s) => s.id),
    }));
    const entrada = { horarios, selecciones };
    const previas = asignarIncremental(entrada).asignaciones;
    const inicio = performance.now();
    const planes = planesCompletos(
      { ...entrada, previas },
      { bloquesPropuestos },
    );
    const ms = performance.now() - inicio;
    expect(ms).toBeLessThan(1000);
    expect(planes.filter((p) => p.tipo === "predefinidos")).toHaveLength(3);
    expect(planes.filter((p) => p.tipo === "mixtos").length).toBeGreaterThan(0);
  });
});

/**
 * Mejor cobertura de cada tipo, probando todas las asignaciones en que nadie
 * recibe menos que en `actual`: los cupos que sobran en los horarios pasan a
 * los puntos que el tipo permite y que quedaron con gente de más.
 */
function mejorCobertura(
  entrada: EntradaAsignacion,
  bloques: BloquePropuesto[],
  actual: Asignacion[],
): Record<TipoPlan, number | null> {
  const { horarios, selecciones } = entrada;
  type P = {
    clave: string;
    dia: number;
    horaInicio: string;
    horaTermino: string;
    cupos: number;
    bloque: boolean;
  };
  const puntos: P[] = [
    ...horarios.map((h) => ({
      ...h,
      clave: h.id,
      cupos: h.cantAyudantes,
      bloque: false,
    })),
    ...bloques.map((b) => ({
      ...b,
      clave: b.idBloque,
      cupos: 0,
      bloque: true,
    })),
  ];
  const opciones = selecciones.map((s) => {
    const propias = puntos
      .map((p, i) => [p, i] as const)
      .filter(([p]) =>
        p.bloque
          ? bloques
              .find((b) => b.idBloque === p.clave)!
              .selecciones.includes(s.id)
          : s.horarios.includes(p.clave),
      )
      .map(([, i]) => i);
    const minimo = actual.filter((a) => a.idSeleccion === s.id).length;
    const conjuntos: number[][] = [];
    for (let m = 0; m < 1 << propias.length; m++) {
      const c = propias.filter((_, k) => m & (1 << k));
      if (c.length < minimo || c.length > s.cantAyudantias) continue;
      if (
        c.some((a, i) =>
          c.some((b, j) => j > i && chocan(puntos[a], puntos[b])),
        )
      )
        continue;
      conjuntos.push(c);
    }
    return conjuntos;
  });

  const mejor: Record<TipoPlan, number | null> = {
    predefinidos: null,
    propuestos: null,
    mixtos: null,
  };
  const n = puntos.map(() => 0);
  const evaluar = () => {
    let normal = 0;
    let sobraH = 0;
    let sobraB = 0;
    let libres = 0;
    puntos.forEach((p, i) => {
      if (p.bloque) sobraB += n[i];
      else {
        normal += Math.min(n[i], p.cupos);
        sobraH += Math.max(0, n[i] - p.cupos);
        libres += Math.max(0, p.cupos - n[i]);
      }
    });
    const mejorar = (tipo: TipoPlan, valor: number) => {
      if (mejor[tipo] === null || valor > mejor[tipo]!) mejor[tipo] = valor;
    };
    mejorar("predefinidos", normal + Math.min(sobraH, libres));
    mejorar("propuestos", normal + Math.min(sobraB, libres));
    if (sobraH >= 1 && sobraB >= 1 && libres >= 2)
      mejorar("mixtos", normal + Math.min(sobraH + sobraB, libres));
  };
  const recorrer = (k: number) => {
    if (k === opciones.length) return evaluar();
    for (const c of opciones[k]) {
      for (const i of c) n[i]++;
      recorrer(k + 1);
      for (const i of c) n[i]--;
    }
  };
  recorrer(0);
  return mejor;
}
