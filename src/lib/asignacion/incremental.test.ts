import { describe, expect, it } from "vitest";
import {
  asignar,
  asignarIncremental,
  avisosParaCompletar,
  bloquesQueAyudan,
  chocan,
  proponerSoluciones,
  type Asignacion,
  type BloquePropuesto,
  type HorarioEntrada,
  type Movimiento,
  type Propuesta,
  type SeleccionEntrada,
} from "./algoritmo";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const BLOQUES = [
  ["08:15", "09:25"],
  ["09:40", "10:50"],
  ["11:05", "12:15"],
  ["14:00", "15:10"],
  // Se solapa con el primero: quedan en el mismo grupo de choque.
  ["08:45", "09:30"],
] as const;
const SOLAPADO = 4;

function horario(
  id: string,
  dia: number,
  bloque: number,
  cantAyudantes = 1,
): HorarioEntrada {
  const [horaInicio, horaTermino] = BLOQUES[bloque];
  return { id, dia, horaInicio, horaTermino, cantAyudantes };
}

function seleccion(
  id: string,
  horarios: string[],
  cantAyudantias = 1,
): SeleccionEntrada {
  return { id, horarios, cantAyudantias };
}

/** Bloque (por defecto, "día-minuto de inicio") de un horario. */
const bloqueDe = (h: HorarioEntrada) =>
  `${h.dia}-${Number(h.horaInicio.slice(0, 2)) * 60 + Number(h.horaInicio.slice(3, 5))}`;

function cargas(asignaciones: readonly Asignacion[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const a of asignaciones)
    c.set(a.idSeleccion, (c.get(a.idSeleccion) ?? 0) + 1);
  return c;
}

/** Verifica una asignación sin fijas; devuelve la cobertura. */
function verificar(
  horarios: readonly HorarioEntrada[],
  selecciones: readonly SeleccionEntrada[],
  asignaciones: readonly Asignacion[],
): number {
  const h = new Map(horarios.map((x) => [x.id, x]));
  const s = new Map(selecciones.map((x) => [x.id, x]));
  const porHorario = new Map<string, number>();
  const porPersona = new Map<string, HorarioEntrada[]>();
  const pares = new Set<string>();
  for (const a of asignaciones) {
    const par = `${a.idSeleccion}|${a.idHorario}`;
    expect(pares.has(par), `par repetido ${par}`).toBe(false);
    pares.add(par);
    const sel = s.get(a.idSeleccion)!;
    const hor = h.get(a.idHorario)!;
    expect(sel.horarios, `disponibilidad de ${sel.id}`).toContain(hor.id);
    for (const otro of porPersona.get(sel.id) ?? [])
      expect(chocan(otro, hor), `choque en ${sel.id}`).toBe(false);
    porPersona.set(sel.id, [...(porPersona.get(sel.id) ?? []), hor]);
    porHorario.set(hor.id, (porHorario.get(hor.id) ?? 0) + 1);
  }
  for (const [id, n] of porHorario)
    expect(n, `cupos de ${id}`).toBeLessThanOrEqual(h.get(id)!.cantAyudantes);
  for (const [id, l] of porPersona)
    expect(l.length, `máximo de ${id}`).toBeLessThanOrEqual(
      s.get(id)!.cantAyudantias,
    );
  return asignaciones.length;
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

/** Caso al azar chico: pocos días y bloques, la gente marca bloques enteros. */
function casoChico(semilla: number, maxHorarios = 5, maxPersonas = 4) {
  const rnd = aleatorio(semilla);
  const horarios: HorarioEntrada[] = [];
  const n = 2 + Math.floor(rnd() * (maxHorarios - 1));
  for (let i = 0; i < n; i++)
    horarios.push(
      horario(
        `h${i}`,
        1 + Math.floor(rnd() * 2),
        [0, 1, SOLAPADO][Math.floor(rnd() * 3)],
        1 + Math.floor(rnd() * 2),
      ),
    );
  const bloques = [...new Set(horarios.map(bloqueDe))];
  const selecciones: SeleccionEntrada[] = [];
  for (let i = 0; i < 1 + Math.floor(rnd() * maxPersonas); i++) {
    const marcados = bloques.filter(() => rnd() < 0.4);
    selecciones.push(
      seleccion(
        `s${i}`,
        horarios.filter((h) => marcados.includes(bloqueDe(h))).map((h) => h.id),
        1 + Math.floor(rnd() * 2),
      ),
    );
  }
  return { rnd, horarios, selecciones };
}

/** Caso grande con tantos cupos como capacidades y poca disponibilidad. */
function casoGrande(personas: number, semilla: number, marca = 0.15) {
  const rnd = aleatorio(semilla);
  const horarios: HorarioEntrada[] = [];
  for (let dia = 1; dia <= 5; dia++)
    for (let b = 0; b < SOLAPADO; b++)
      for (let p = 1; p <= 8; p++)
        horarios.push({ ...horario(`d${dia}b${b}p${p}`, dia, b, 0) });
  const bloques = [...new Set(horarios.map(bloqueDe))];
  const selecciones = Array.from({ length: personas }, (_, i) => {
    const marcados = bloques.filter(() => rnd() < marca);
    return seleccion(
      `s${i}`,
      horarios.filter((h) => marcados.includes(bloqueDe(h))).map((h) => h.id),
      1 + Math.floor(rnd() * 3),
    );
  });
  const capacidades = selecciones.reduce((t, s) => t + s.cantAyudantias, 0);
  for (let k = 0; k < capacidades; k++)
    horarios[(k * 7) % horarios.length].cantAyudantes++;
  return { rnd, horarios, selecciones };
}

/**
 * ¿Existe una asignación en que `persona` recibe más que hoy y nadie recibe
 * menos? Búsqueda exhaustiva.
 */
function existeMejoraPara(
  horarios: HorarioEntrada[],
  selecciones: SeleccionEntrada[],
  actuales: Map<string, number>,
  persona: string,
): boolean {
  const pares = selecciones.flatMap((s) =>
    [...new Set(s.horarios)].map((idH) => ({
      s,
      h: horarios.find((x) => x.id === idH)!,
    })),
  );
  const uso = new Map<string, number>();
  const tomados = new Map<string, HorarioEntrada[]>();
  const recorrer = (i: number): boolean => {
    if (i === pares.length)
      return selecciones.every((s) => {
        const n = tomados.get(s.id)?.length ?? 0;
        const antes = actuales.get(s.id) ?? 0;
        return s.id === persona ? n > antes : n >= antes;
      });
    if (recorrer(i + 1)) return true;
    const { s, h } = pares[i];
    const lista = tomados.get(s.id) ?? [];
    const u = uso.get(h.id) ?? 0;
    if (
      u < h.cantAyudantes &&
      lista.length < s.cantAyudantias &&
      lista.every((o) => !chocan(o, h))
    ) {
      uso.set(h.id, u + 1);
      tomados.set(s.id, [...lista, h]);
      const ok = recorrer(i + 1);
      uso.set(h.id, u);
      tomados.set(s.id, lista);
      if (ok) return true;
    }
    return false;
  };
  return recorrer(0);
}

const NUEVO = "horario-nuevo";

/**
 * Aplica una propuesta: devuelve los horarios, selecciones y asignaciones que
 * resultan, para verificarlas.
 */
function aplicar(
  horarios: HorarioEntrada[],
  selecciones: SeleccionEntrada[],
  asignaciones: Asignacion[],
  u: string,
  p: Propuesta,
  bloquesPropuestos: BloquePropuesto[] = [],
) {
  let hs = horarios.map((h) => ({ ...h }));
  let ss = selecciones.map((s) => ({ ...s, horarios: [...s.horarios] }));
  const restar = (id: string) => hs.find((h) => h.id === id)!.cantAyudantes--;
  let movimientos: Movimiento[] = [];
  if (p.tipo === "traspasar") {
    restar(u);
    hs.find((h) => h.id === p.hacia)!.cantAyudantes++;
    movimientos = p.movimientos;
  } else if (p.tipo === "bloquePropuesto") {
    restar(u);
    const b = bloquesPropuestos.find((x) => x.idBloque === p.idBloque)!;
    hs = [...hs, { id: NUEVO, ...b, cantAyudantes: 1 }];
    ss = ss.map((s) =>
      b.selecciones.includes(s.id)
        ? { ...s, horarios: [...s.horarios, NUEVO] }
        : s,
    );
    movimientos = p.movimientos;
  } else if (p.tipo === "fueraDeDisponibilidad") {
    ss = ss.map((s) =>
      s.id === p.idSeleccion ? { ...s, horarios: [...s.horarios, u] } : s,
    );
    movimientos = p.movimientos;
  } else if (p.tipo === "bajarCupo") restar(u);

  const resultado = asignaciones.map((a) => ({ ...a }));
  for (const m of movimientos) {
    if (m.desde !== null) {
      const k = resultado.findIndex(
        (a) => a.idSeleccion === m.idSeleccion && a.idHorario === m.desde,
      );
      expect(k, `${m.idSeleccion} no estaba en ${m.desde}`).toBeGreaterThan(-1);
      resultado.splice(k, 1);
    }
    resultado.push({ idSeleccion: m.idSeleccion, idHorario: m.hacia ?? NUEVO });
  }
  return { horarios: hs, selecciones: ss, asignaciones: resultado };
}

// ---------------------------------------------------------------------------
// Asignación incremental
// ---------------------------------------------------------------------------

describe("asignarIncremental", () => {
  it("gana quien llega primero: nadie pierde su lugar", () => {
    const horarios = [horario("lun", 1, 0)];
    const selecciones = [seleccion("nico", ["lun"]), seleccion("ana", ["lun"])];
    const r = asignarIncremental({
      horarios,
      selecciones,
      previas: [{ idSeleccion: "ana", idHorario: "lun" }],
    });
    expect(r.asignaciones).toEqual([{ idSeleccion: "ana", idHorario: "lun" }]);
  });

  it("mueve a alguien dentro de lo que marcó para hacer espacio", () => {
    const horarios = [horario("lun", 1, 0), horario("mar", 2, 0)];
    const selecciones = [
      seleccion("ana", ["lun", "mar"]),
      seleccion("nico", ["lun"]),
    ];
    const r = asignarIncremental({
      horarios,
      selecciones,
      previas: [{ idSeleccion: "ana", idHorario: "lun" }],
    });
    expect(r.cuposCubiertos).toBe(2);
    expect(r.asignaciones).toEqual(
      expect.arrayContaining([
        { idSeleccion: "ana", idHorario: "mar" },
        { idSeleccion: "nico", idHorario: "lun" },
      ]),
    );
  });

  it("descarta las previas que ya no son válidas", () => {
    const horarios = [
      horario("lun-a", 1, 0),
      horario("lun-b", 1, 0),
      horario("mar", 2, 0),
      horario("mie", 3, 0),
    ];
    const selecciones = [
      seleccion("ana", ["lun-a", "lun-b", "mar"], 3),
      seleccion("beto", ["mar"]),
      seleccion("caro", ["mie"]),
    ];
    const r = asignarIncremental({
      horarios,
      selecciones,
      previas: [
        { idSeleccion: "ana", idHorario: "lun-a" },
        { idSeleccion: "ana", idHorario: "lun-b" }, // choca con lun-a
        { idSeleccion: "ana", idHorario: "mie" }, // no lo marcó
        { idSeleccion: "ana", idHorario: "mar" },
        { idSeleccion: "beto", idHorario: "mar" }, // mar ya está lleno
        { idSeleccion: "x", idHorario: "mar" }, // no existe
        { idSeleccion: "ana", idHorario: "mar" }, // repetida
      ],
    });
    verificar(horarios, selecciones, r.asignaciones);
    expect(r.asignaciones).toEqual(
      expect.arrayContaining([
        { idSeleccion: "ana", idHorario: "lun-a" },
        { idSeleccion: "ana", idHorario: "mar" },
        { idSeleccion: "caro", idHorario: "mie" },
      ]),
    );
    expect(r.asignaciones).toHaveLength(3);
  });

  it("descarta previas que chocan con una fija o pasan el máximo", () => {
    const horarios = [horario("lun-a", 1, 0), horario("lun-b", 1, 0)];
    const r = asignarIncremental({
      horarios,
      selecciones: [seleccion("ana", ["lun-a", "lun-b"], 2)],
      fijas: [{ idSeleccion: "ana", idHorario: "lun-a" }],
      previas: [{ idSeleccion: "ana", idHorario: "lun-b" }],
    });
    expect(r.asignaciones).toEqual([]);
    expect(r.cuposCubiertos).toBe(1);
  });

  it("en línea, nadie pierde ayudantías y la cobertura es máxima", () => {
    for (let semilla = 1; semilla <= 60; semilla++) {
      const { horarios, selecciones } = casoGrande(40, semilla, 0.2);
      let previas: Asignacion[] = [];
      let antes = new Map<string, number>();
      for (let k = 1; k <= selecciones.length; k += 3) {
        const llegaron = selecciones.slice(0, k);
        const r = asignarIncremental({
          horarios,
          selecciones: llegaron,
          previas,
        });
        verificar(horarios, llegaron, r.asignaciones);
        const ahora = cargas(r.asignaciones);
        for (const [id, n] of antes)
          expect(ahora.get(id) ?? 0, `semilla ${semilla}, ${id}`).toBe(n);
        expect(r.cuposCubiertos).toBe(
          asignar(horarios, llegaron).cuposCubiertos,
        );
        previas = r.asignaciones;
        antes = ahora;
      }
    }
  });

  it("recalcula con 1000 postulantes en menos de 100 ms", () => {
    const { horarios, selecciones } = casoGrande(1000, 7, 0.3);
    const previas = asignar(horarios, selecciones.slice(0, 999)).asignaciones;
    const inicio = performance.now();
    const r = asignarIncremental({ horarios, selecciones, previas });
    const ms = performance.now() - inicio;
    verificar(horarios, selecciones, r.asignaciones);
    expect(ms).toBeLessThan(100);
  });
});

// ---------------------------------------------------------------------------
// Bloques que ayudan
// ---------------------------------------------------------------------------

describe("bloquesQueAyudan", () => {
  const horarios = [
    { ...horario("lun", 1, 0), idBloque: "LUN" },
    { ...horario("mar", 2, 0), idBloque: "MAR" },
    { ...horario("mie", 3, 0), idBloque: "MIE" },
    { ...horario("vie", 5, 0), idBloque: "VIE" },
  ];

  it("propone los bloques con cupo libre, directo o en cadena", () => {
    const selecciones = [
      seleccion("ana", [], 1),
      seleccion("beto", ["lun", "vie"]),
      seleccion("caro", ["mar"]),
    ];
    const previas = [
      { idSeleccion: "beto", idHorario: "lun" },
      { idSeleccion: "caro", idHorario: "mar" },
    ];
    // mie y vie están libres. lun sirve porque Beto puede pasarse a vie; mar
    // no, porque Caro no tiene a dónde moverse.
    expect(bloquesQueAyudan({ horarios, selecciones, previas }, "ana")).toEqual(
      ["LUN", "MIE", "VIE"],
    );
  });

  it("no propone un bloque que solo ayuda a otra persona", () => {
    // Ana puede 2 pero solo marcó lun (8:15). El bloque de las 8:45 choca con
    // lun: si Ana se cambia, Caro toma lun, pero Ana no recibe más.
    const hs = [horario("lun", 1, 0), horario("lun-845", 1, SOLAPADO)];
    const selecciones = [
      seleccion("ana", ["lun"], 2),
      seleccion("caro", ["lun"]),
    ];
    expect(
      bloquesQueAyudan(
        {
          horarios: hs,
          selecciones,
          previas: [{ idSeleccion: "ana", idHorario: "lun" }],
        },
        "ana",
      ),
    ).toEqual([]);
  });

  it("no propone nada a quien ya tiene su máximo", () => {
    const selecciones = [seleccion("ana", ["lun"], 1)];
    expect(bloquesQueAyudan({ horarios, selecciones }, "ana")).toEqual([]);
  });

  it("no propone bloques que ya marcó ni que chocan con sus fijas", () => {
    const hs = [...horarios, { ...horario("lun-2", 1, 0), idBloque: "LUN2" }];
    const r = bloquesQueAyudan(
      {
        horarios: hs,
        selecciones: [seleccion("ana", ["mar"], 3)],
        fijas: [{ idSeleccion: "ana", idHorario: "lun" }],
      },
      "ana",
    );
    expect(r).toEqual(["MIE", "VIE"]);
  });

  it("no propone horarios de los que el encargado sacó a la persona", () => {
    const hs = [...horarios, { ...horario("mie-2", 3, 1), idBloque: "MIE" }];
    const entrada = { horarios: hs, selecciones: [seleccion("ana", [], 1)] };
    expect(bloquesQueAyudan(entrada, "ana", ["lun", "mie"])).toEqual([
      "MAR",
      "MIE",
      "VIE",
    ]);
    expect(bloquesQueAyudan(entrada, "ana", ["mie", "mie-2"])).toEqual([
      "LUN",
      "MAR",
      "VIE",
    ]);
  });

  it("coincide con la búsqueda exhaustiva en 300 casos chicos", () => {
    for (let semilla = 1; semilla <= 300; semilla++) {
      const { horarios, selecciones } = casoChico(semilla, 4, 3);
      const actual = asignar(horarios, selecciones);
      const antes = cargas(actual.asignaciones);
      const bloques = [...new Set(horarios.map(bloqueDe))];
      for (const s of selecciones) {
        const r = bloquesQueAyudan(
          { horarios, selecciones, previas: actual.asignaciones },
          s.id,
        );
        const esperado = bloques.filter((b) => {
          const delBloque = horarios.filter((h) => bloqueDe(h) === b);
          if (delBloque.some((h) => s.horarios.includes(h.id))) return false;
          const con = selecciones.map((x) =>
            x.id === s.id
              ? {
                  ...x,
                  horarios: [...x.horarios, ...delBloque.map((h) => h.id)],
                }
              : x,
          );
          return existeMejoraPara(horarios, con, antes, s.id);
        });
        expect(r, `semilla ${semilla}, ${s.id}`).toEqual(
          esperado.sort(
            (a, b) =>
              Number(a.split("-")[0]) - Number(b.split("-")[0]) ||
              Number(a.split("-")[1]) - Number(b.split("-")[1]),
          ),
        );
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Avisos para completar la asignación
// ---------------------------------------------------------------------------

describe("avisosParaCompletar", () => {
  const ordenBloque = (a: string, b: string) =>
    Number(a.split("-")[0]) - Number(b.split("-")[0]) ||
    Number(a.split("-")[1]) - Number(b.split("-")[1]);

  it("no avisa si la asignación está completa", () => {
    const horarios = [horario("lun", 1, 0)];
    const selecciones = [seleccion("ana", ["lun"]), seleccion("beto", [])];
    expect(avisosParaCompletar({ horarios, selecciones })).toEqual([]);
  });

  // Ana está en lun; beto marcó lun pero no cabe; caro no marcó nada. Vie no
  // tiene a nadie: beto y caro pueden tomarlo, y ana también, si le deja lun
  // a beto.
  const horarios = [horario("lun", 1, 0), horario("vie", 5, 0)];
  const selecciones = [
    seleccion("ana", ["lun"]),
    seleccion("beto", ["lun"]),
    seleccion("caro", []),
  ];
  const previas = [{ idSeleccion: "ana", idHorario: "lun" }];

  it("avisa a quien puede cubrir un cupo, directo o cediendo su lugar", () => {
    expect(avisosParaCompletar({ horarios, selecciones, previas })).toEqual([
      { idSeleccion: "ana", bloques: ["5-495"] },
      { idSeleccion: "beto", bloques: ["5-495"] },
      { idSeleccion: "caro", bloques: ["5-495"] },
    ]);
  });

  it("no pide bloques de horarios de los que el encargado sacó a la persona", () => {
    expect(
      avisosParaCompletar(
        { horarios, selecciones, previas },
        new Map([["caro", ["vie"]]]),
      ),
    ).toEqual([
      { idSeleccion: "ana", bloques: ["5-495"] },
      { idSeleccion: "beto", bloques: ["5-495"] },
    ]);
  });

  it("coincide con la búsqueda exhaustiva en 300 casos chicos", () => {
    let conAvisos = 0;
    for (let semilla = 1; semilla <= 300; semilla++) {
      const { horarios, selecciones } = casoChico(semilla, 5, 4);
      const actual = asignar(horarios, selecciones);
      const previas = actual.asignaciones;
      const bloques = [...new Set(horarios.map(bloqueDe))].sort(ordenBloque);
      const esperado = selecciones.flatMap((s) => {
        const sirven = bloques.filter((b) => {
          const delBloque = horarios.filter((h) => bloqueDe(h) === b);
          if (delBloque.some((h) => s.horarios.includes(h.id))) return false;
          const con = selecciones.map((x) =>
            x.id === s.id
              ? {
                  ...x,
                  horarios: [...x.horarios, ...delBloque.map((h) => h.id)],
                }
              : x,
          );
          // asignarIncremental no le quita ayudantías a nadie.
          return (
            asignarIncremental({ horarios, selecciones: con, previas })
              .cuposCubiertos > actual.cuposCubiertos
          );
        });
        return sirven.length > 0
          ? [{ idSeleccion: s.id, bloques: sirven }]
          : [];
      });
      const r = avisosParaCompletar({ horarios, selecciones, previas });
      expect(r, `semilla ${semilla}`).toEqual(esperado);
      if (r.length > 0) conAvisos++;
    }
    expect(conAvisos).toBeGreaterThan(50);
  });

  it("calcula los avisos de 1000 postulantes en menos de 1 segundo", () => {
    const { horarios, selecciones } = casoGrande(1000, 11, 0.06);
    const actual = asignar(horarios, selecciones);
    expect(actual.sinCubrir.length).toBeGreaterThan(0);
    const inicio = performance.now();
    const r = avisosParaCompletar({
      horarios,
      selecciones,
      previas: actual.asignaciones,
    });
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(r.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Propuestas
// ---------------------------------------------------------------------------

describe("proponerSoluciones", () => {
  it("no propone nada si la asignación está completa", () => {
    expect(
      proponerSoluciones({
        horarios: [horario("lun", 1, 0)],
        selecciones: [seleccion("ana", ["lun"])],
      }),
    ).toEqual([]);
  });

  // Lun y Vie con un cupo. Ana y Caro solo pueden Lun; Ana llegó primero.
  const horarios = [
    { ...horario("lun", 1, 0), idBloque: "LUN" },
    { ...horario("vie", 5, 3), idBloque: "VIE" },
  ];
  const selecciones = [seleccion("ana", ["lun"]), seleccion("caro", ["lun"])];
  const previas = [{ idSeleccion: "ana", idHorario: "lun" }];
  const entrada = { horarios, selecciones, previas };
  const cobertura = { cuposCubiertos: 2, cuposTotales: 2 };

  it("propone traspasar el cupo a un horario con gente disponible", () => {
    const [vie] = proponerSoluciones(entrada);
    expect(vie).toMatchObject({ idHorario: "vie", faltan: 1 });
    expect(vie.propuestas[0]).toEqual({
      tipo: "traspasar",
      hacia: "lun",
      movimientos: [{ idSeleccion: "caro", desde: null, hacia: "lun" }],
      cobertura,
    });
  });

  it("propone asignar fuera de disponibilidad, también en cadena", () => {
    const [vie] = proponerSoluciones(entrada);
    const fuera = vie.propuestas.filter(
      (p) => p.tipo === "fueraDeDisponibilidad",
    );
    // Caro directo; Ana dejando Lun a Caro (más movimientos, va después).
    expect(fuera).toEqual([
      {
        tipo: "fueraDeDisponibilidad",
        idSeleccion: "caro",
        movimientos: [
          {
            idSeleccion: "caro",
            desde: null,
            hacia: "vie",
            fueraDeDisponibilidad: true,
          },
        ],
        cobertura,
      },
      {
        tipo: "fueraDeDisponibilidad",
        idSeleccion: "ana",
        movimientos: [
          { idSeleccion: "caro", desde: null, hacia: "lun" },
          {
            idSeleccion: "ana",
            desde: "lun",
            hacia: "vie",
            fueraDeDisponibilidad: true,
          },
        ],
        cobertura,
      },
    ]);
  });

  it("propone traspasar a un bloque que propusieron postulantes", () => {
    const [vie] = proponerSoluciones(entrada, {
      bloquesPropuestos: [
        {
          idBloque: "JUE",
          dia: 4,
          horaInicio: "08:15",
          horaTermino: "09:25",
          selecciones: ["caro"],
        },
        {
          idBloque: "LUN-TARDE",
          dia: 1,
          horaInicio: "14:00",
          horaTermino: "15:10",
          selecciones: ["ana"],
        },
      ],
    });
    expect(vie.propuestas.filter((p) => p.tipo === "bloquePropuesto")).toEqual([
      {
        tipo: "bloquePropuesto",
        idBloque: "JUE",
        postulantes: 1,
        movimientos: [{ idSeleccion: "caro", desde: null, hacia: null }],
        cobertura,
      },
      {
        tipo: "bloquePropuesto",
        idBloque: "LUN-TARDE",
        postulantes: 1,
        movimientos: [
          { idSeleccion: "caro", desde: null, hacia: "lun" },
          { idSeleccion: "ana", desde: "lun", hacia: null },
        ],
        cobertura,
      },
    ]);
  });

  it("propone avisar a quienes pueden completar el cupo", () => {
    const [vie] = proponerSoluciones(entrada);
    expect(vie.propuestas.find((p) => p.tipo === "avisar")).toEqual({
      tipo: "avisar",
      personas: [
        { idSeleccion: "ana", bloques: ["VIE"] },
        { idSeleccion: "caro", bloques: ["VIE"] },
      ],
    });
  });

  it("fuera de disponibilidad respeta los choques con lo que ya tiene", () => {
    // Ana puede 2 y está en lun (8:15). El horario sin cubrir (8:45) choca con
    // lun: Ana solo puede tomarlo si deja lun, y Caro lo toma.
    const hs = [horario("lun", 1, 0), horario("lun-845", 1, SOLAPADO)];
    const [u] = proponerSoluciones({
      horarios: hs,
      selecciones: [seleccion("ana", ["lun"], 2), seleccion("caro", ["lun"])],
      previas: [{ idSeleccion: "ana", idHorario: "lun" }],
    });
    const ana = u.propuestas.find(
      (p) => p.tipo === "fueraDeDisponibilidad" && p.idSeleccion === "ana",
    );
    expect(ana?.tipo === "fueraDeDisponibilidad" && ana.movimientos).toEqual([
      { idSeleccion: "caro", desde: null, hacia: "lun" },
      {
        idSeleccion: "ana",
        desde: "lun",
        hacia: "lun-845",
        fueraDeDisponibilidad: true,
      },
    ]);
  });

  it("omite a quien tiene horarios de dos grupos que chocan con el bloque", () => {
    // Ana tiene 8:15 y 9:40; el bloque propuesto (9:00 a 10:00) choca con los
    // dos. Caro podría tomar el de 8:15, pero Ana igual chocaría con el de 9:40.
    const hs = [horario("a", 1, 0), horario("b", 1, 1), horario("vie", 5, 0)];
    const [vie] = proponerSoluciones(
      {
        horarios: hs,
        selecciones: [
          seleccion("ana", ["a", "b"], 3),
          seleccion("caro", ["a"]),
        ],
        previas: [
          { idSeleccion: "ana", idHorario: "a" },
          { idSeleccion: "ana", idHorario: "b" },
        ],
      },
      {
        bloquesPropuestos: [
          {
            idBloque: "P",
            dia: 1,
            horaInicio: "09:00",
            horaTermino: "10:00",
            selecciones: ["ana"],
          },
        ],
      },
    );
    expect(vie.propuestas.some((p) => p.tipo === "bloquePropuesto")).toBe(
      false,
    );
  });

  it("termina siempre con bajar el cupo", () => {
    const [vie] = proponerSoluciones(entrada);
    expect(vie.propuestas.at(-1)).toEqual({
      tipo: "bajarCupo",
      cobertura: { cuposCubiertos: 1, cuposTotales: 1 },
    });
  });

  it("ordena los traspasos por cercanía y respeta el límite", () => {
    const hs = [
      horario("vie", 5, 3),
      horario("lun", 1, 0),
      horario("vie-temprano", 5, 0),
      horario("jue", 4, 3),
    ];
    const ss = [
      seleccion("a", ["lun"]),
      seleccion("b", ["lun"]),
      seleccion("c", ["vie-temprano"]),
      seleccion("d", ["vie-temprano"]),
      seleccion("e", ["jue"]),
      seleccion("f", ["jue"]),
    ];
    const [vie] = proponerSoluciones(
      { horarios: hs, selecciones: ss },
      { limite: 2 },
    );
    expect(
      vie.propuestas
        .filter((p) => p.tipo === "traspasar")
        .map((p) => p.tipo === "traspasar" && p.hacia),
    ).toEqual(["vie-temprano", "jue"]);
  });

  it("todas las propuestas son válidas y no falta ninguna (300 casos)", () => {
    for (let semilla = 1; semilla <= 300; semilla++) {
      const { rnd, horarios, selecciones } = casoChico(semilla);
      const bloquesPropuestos: BloquePropuesto[] = [
        { dia: 1, bloque: 2 },
        { dia: 2, bloque: 0 },
      ].map(({ dia, bloque }) => ({
        idBloque: `P${dia}${bloque}`,
        dia,
        horaInicio: BLOQUES[bloque][0],
        horaTermino: BLOQUES[bloque][1],
        selecciones: selecciones.filter(() => rnd() < 0.4).map((s) => s.id),
      }));
      const actual = asignar(horarios, selecciones);
      const antes = cargas(actual.asignaciones);
      const r = proponerSoluciones(
        { horarios, selecciones, previas: actual.asignaciones },
        { bloquesPropuestos, limite: Infinity },
      );
      expect(r.map((x) => x.idHorario)).toEqual(
        actual.sinCubrir.map((x) => x.idHorario),
      );
      const caso = `semilla ${semilla}`;

      for (const { idHorario: u, propuestas } of r) {
        // Cada propuesta, aplicada, cubre un cupo más sin que nadie pierda.
        for (const p of propuestas) {
          if (p.tipo === "avisar") continue;
          const d = aplicar(
            horarios,
            selecciones,
            actual.asignaciones,
            u,
            p,
            bloquesPropuestos,
          );
          const cubiertos = verificar(
            d.horarios,
            d.selecciones,
            d.asignaciones,
          );
          expect(cubiertos, `${caso}, ${p.tipo}`).toBe(
            p.cobertura.cuposCubiertos,
          );
          const despues = cargas(d.asignaciones);
          for (const [id, n] of antes)
            expect(
              despues.get(id) ?? 0,
              `${caso}, ${p.tipo}`,
            ).toBeGreaterThanOrEqual(n);
        }

        // Y no falta ninguna: se compara con recalcular el máximo.
        const maximo = (hs: HorarioEntrada[], ss: SeleccionEntrada[]) =>
          asignar(hs, ss).cuposCubiertos;
        const conCupos = (cambios: Record<string, number>) =>
          horarios.map((h) => ({
            ...h,
            cantAyudantes: h.cantAyudantes + (cambios[h.id] ?? 0),
          }));
        const hacia = (tipo: Propuesta["tipo"]) =>
          propuestas
            .filter((p) => p.tipo === tipo)
            .map((p) =>
              p.tipo === "traspasar"
                ? p.hacia
                : p.tipo === "bloquePropuesto"
                  ? p.idBloque
                  : p.tipo === "fueraDeDisponibilidad"
                    ? p.idSeleccion
                    : "",
            )
            .sort();

        expect(hacia("traspasar"), `${caso}, traspasos`).toEqual(
          horarios
            .filter(
              (h) =>
                h.id !== u &&
                maximo(conCupos({ [u]: -1, [h.id]: 1 }), selecciones) ===
                  actual.cuposCubiertos + 1,
            )
            .map((h) => h.id)
            .sort(),
        );

        expect(hacia("bloquePropuesto"), `${caso}, bloques`).toEqual(
          bloquesPropuestos
            .filter((b) => {
              const hs = [
                ...conCupos({ [u]: -1 }),
                { id: NUEVO, ...b, cantAyudantes: 1 },
              ];
              const ss = selecciones.map((s) =>
                b.selecciones.includes(s.id)
                  ? { ...s, horarios: [...s.horarios, NUEVO] }
                  : s,
              );
              return maximo(hs, ss) === actual.cuposCubiertos + 1;
            })
            .map((b) => b.idBloque)
            .sort(),
        );

        expect(hacia("fueraDeDisponibilidad"), `${caso}, fuera`).toEqual(
          selecciones
            .filter(
              (s) =>
                !s.horarios.includes(u) &&
                maximo(
                  horarios,
                  selecciones.map((x) =>
                    x.id === s.id ? { ...x, horarios: [...x.horarios, u] } : x,
                  ),
                ) ===
                  actual.cuposCubiertos + 1,
            )
            .map((s) => s.id)
            .sort(),
        );

        // Avisar: marcar el bloque permite cubrir u (los demás horarios sin
        // cubrir se congelan en lo que tienen).
        const congelados = horarios.map((h) => {
          const falta = actual.sinCubrir.find((x) => x.idHorario === h.id);
          return h.id !== u && falta
            ? { ...h, cantAyudantes: h.cantAyudantes - falta.faltan }
            : h;
        });
        const base = maximo(congelados, selecciones);
        const avisar = propuestas.find((p) => p.tipo === "avisar");
        const obtenidos =
          avisar?.tipo === "avisar"
            ? avisar.personas.flatMap((x) =>
                x.bloques.map((b) => `${x.idSeleccion}:${b}`),
              )
            : [];
        const esperados = selecciones.flatMap((s) =>
          [...new Set(horarios.map(bloqueDe))]
            .filter((b) => {
              const delBloque = horarios
                .filter((h) => bloqueDe(h) === b)
                .map((h) => h.id);
              if (delBloque.some((id) => s.horarios.includes(id))) return false;
              const ss = selecciones.map((x) =>
                x.id === s.id
                  ? { ...x, horarios: [...x.horarios, ...delBloque] }
                  : x,
              );
              return maximo(congelados, ss) === base + 1;
            })
            .map((b) => `${s.id}:${b}`),
        );
        expect(obtenidos.sort(), `${caso}, avisos`).toEqual(esperados.sort());
      }
    }
  });

  it("propone para 1000 postulantes en menos de 1 segundo", () => {
    const { horarios, selecciones } = casoGrande(1000, 11, 0.06);
    const actual = asignar(horarios, selecciones);
    expect(actual.sinCubrir.length).toBeGreaterThan(0);
    const bloquesPropuestos = [0, 1, 2].map((b) => ({
      idBloque: `sab-${b}`,
      dia: 6,
      horaInicio: BLOQUES[b][0],
      horaTermino: BLOQUES[b][1],
      selecciones: selecciones.slice(b * 10, b * 10 + 10).map((s) => s.id),
    }));
    const inicio = performance.now();
    const r = proponerSoluciones(
      { horarios, selecciones, previas: actual.asignaciones },
      { bloquesPropuestos },
    );
    const ms = performance.now() - inicio;
    expect(r).toHaveLength(actual.sinCubrir.length);
    expect(ms).toBeLessThan(1000);
  });
});
