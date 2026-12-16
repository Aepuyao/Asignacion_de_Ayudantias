import { describe, expect, it } from "vitest";
import {
  MAXIMO_SUGERENCIAS,
  seTopan,
  sugerirHorarios,
  textoCobertura,
} from "./sugerencias";

/** Bloque "lun-1": lunes, primer módulo. */
function bloque(id: string, dia: number, inicio: string, termino: string) {
  return { id, dia, horaInicio: inicio, horaTermino: termino, etiqueta: null };
}

const LUN1 = bloque("lun1", 1, "08:15", "09:25");
const LUN2 = bloque("lun2", 1, "09:40", "10:50");
const MAR1 = bloque("mar1", 2, "08:15", "09:25");
const MIE1 = bloque("mie1", 3, "08:15", "09:25");
const JUE1 = bloque("jue1", 4, "08:15", "09:25");
const BLOQUES = [LUN1, LUN2, MAR1, MIE1, JUE1];

const personas = (...nombres: string[]) =>
  nombres.map((n) => ({ id: n.toLowerCase(), nombre: n }));

/** { lun1: ["ana", "juan"] } → votos. */
function votos(porBloque: Record<string, string[]>) {
  return Object.entries(porBloque).flatMap(([idBloque, ids]) =>
    ids.map((idRespuesta) => ({ idRespuesta, idBloque })),
  );
}

const sugerir = (
  porBloque: Record<string, string[]>,
  respuestas: { id: string; nombre: string }[],
  paralelos: 1 | 2,
  extra: {
    cantidad?: number;
    bloqueados?: string[];
    bloques?: typeof BLOQUES;
  } = {},
) =>
  sugerirHorarios({
    bloques: extra.bloques ?? BLOQUES,
    bloqueados: new Set(extra.bloqueados ?? []),
    votos: votos(porBloque),
    respuestas,
    paralelos,
    cantidad: extra.cantidad ?? 3,
  });

describe("sugerirHorarios", () => {
  it("sin respuestas no sugiere nada", () => {
    expect(sugerir({}, [], 1)).toEqual([]);
    expect(sugerir({}, [], 2)).toEqual([]);
  });

  it("un paralelo: los bloques con más alumnos, de mayor a menor", () => {
    const r = sugerir(
      {
        lun1: ["ana"],
        mar1: ["ana", "juan", "luis"],
        mie1: ["ana", "juan"],
      },
      personas("Ana", "Juan", "Luis"),
      1,
    );
    expect(r.map((s) => s.bloques)).toEqual([["mar1"], ["mie1"], ["lun1"]]);
    expect(r.map((s) => s.cubiertos)).toEqual([3, 2, 1]);
    expect(r[1].noPueden.map((p) => p.nombre)).toEqual(["Luis"]);
  });

  it("un paralelo con empate: ordena por día y hora", () => {
    const r = sugerir(
      { jue1: ["ana"], lun2: ["ana"], lun1: ["ana"] },
      personas("Ana"),
      1,
    );
    expect(r.map((s) => s.bloques[0])).toEqual(["lun1", "lun2", "jue1"]);
  });

  it("muestra solo los bloques útiles si son menos que los pedidos", () => {
    const r = sugerir({ lun1: ["ana"] }, personas("Ana"), 1, { cantidad: 5 });
    expect(r).toHaveLength(1);
  });

  it("limita la cantidad a lo pedido y al máximo", () => {
    const todos = { lun1: ["a"], lun2: ["a"], mar1: ["a"], mie1: ["a"] };
    expect(sugerir(todos, personas("A"), 1, { cantidad: 2 })).toHaveLength(2);
    expect(MAXIMO_SUGERENCIAS).toBe(10);
  });

  it("nunca sugiere bloques bloqueados", () => {
    const porBloque = { lun1: ["ana", "juan"], mar1: ["ana"], mie1: ["juan"] };
    const uno = sugerir(porBloque, personas("Ana", "Juan"), 1, {
      bloqueados: ["lun1"],
    });
    expect(uno.flatMap((s) => s.bloques)).not.toContain("lun1");
    const dos = sugerir(porBloque, personas("Ana", "Juan"), 2, {
      bloqueados: ["lun1"],
    });
    expect(dos.flatMap((s) => s.bloques)).not.toContain("lun1");
    expect(dos[0].bloques).toEqual(["mar1", "mie1"]);
  });

  it("un alumno sin bloques cuenta en el total y aparece entre quienes no pueden", () => {
    const r = sugerir(
      { lun1: ["ana"], mar1: ["juan"] },
      personas("Ana", "Juan", "Pedro"),
      2,
    );
    expect(r[0].cubiertos).toBe(2);
    expect(r[0].total).toBe(3);
    expect(r[0].noPueden.map((p) => p.nombre)).toEqual(["Pedro"]);
  });

  it("dos paralelos: el mejor par no incluye el mejor bloque individual", () => {
    // lun1 es el mejor bloque solo (4), pero con cualquier otro cubre a lo
    // más 4 o 5; mar1 + mie1 cubren a los 6.
    const r = sugerir(
      {
        lun1: ["a", "b", "c", "d"],
        mar1: ["a", "b", "e"],
        mie1: ["c", "d", "f"],
      },
      personas("A", "B", "C", "D", "E", "F"),
      2,
    );
    expect(
      sugerir(
        {
          lun1: ["a", "b", "c", "d"],
          mar1: ["a", "b", "e"],
          mie1: ["c", "d", "f"],
        },
        personas("A", "B", "C", "D", "E", "F"),
        1,
      )[0].bloques,
    ).toEqual(["lun1"]);
    expect(r[0].bloques).toEqual(["mar1", "mie1"]);
    expect(r[0].cubiertos).toBe(6);
    expect(r[0].noPueden).toEqual([]);
  });

  it("dos paralelos con empate: prefiere el par que reparte mejor", () => {
    // Cuatro pares cubren a los 4 alumnos; se ordenan por la diferencia entre
    // quienes solo pueden en uno y quienes solo pueden en el otro:
    // lun1+jue1: solo lun1 = c, solo jue1 = d → 0
    // lun1+mar1: solo lun1 = a, b; solo mar1 = d → 1
    // mar1+jue1: solo mar1 = c; solo jue1 = a, b → 1 (empata: día y hora)
    // lun1+mie1: solo lun1 = a, b, c; solo mie1 = d → 2
    const r = sugerir(
      {
        lun1: ["a", "b", "c"],
        mar1: ["c", "d"],
        mie1: ["d"],
        jue1: ["a", "b", "d"],
      },
      personas("A", "B", "C", "D"),
      2,
      { bloques: [LUN1, MAR1, MIE1, JUE1], cantidad: 10 },
    );
    const cubren4 = r.filter((s) => s.cubiertos === 4).map((s) => s.bloques);
    expect(cubren4).toEqual([
      ["lun1", "jue1"],
      ["lun1", "mar1"],
      ["mar1", "jue1"],
      ["lun1", "mie1"],
    ]);
  });

  it("dos paralelos con empate total: ordena por día y hora", () => {
    const r = sugerir(
      { lun1: ["a"], mar1: ["b"], mie1: ["a"], jue1: ["b"] },
      personas("A", "B"),
      2,
      { bloques: [LUN1, MAR1, MIE1, JUE1], cantidad: 10 },
    );
    const completos = r.filter((s) => s.cubiertos === 2).map((s) => s.bloques);
    expect(completos).toEqual([
      ["lun1", "mar1"],
      ["lun1", "jue1"],
      ["mar1", "mie1"],
      ["mie1", "jue1"],
    ]);
  });

  it("un par nunca repite el bloque ni usa bloques que se topan", () => {
    const LUN1B = bloque("lun1b", 1, "09:00", "10:00"); // se topa con lun1
    const r = sugerir(
      { lun1: ["a"], lun1b: ["b"], mar1: ["a"] },
      personas("A", "B"),
      2,
      { bloques: [LUN1, LUN1B, MAR1], cantidad: 10 },
    );
    for (const s of r) expect(new Set(s.bloques).size).toBe(2);
    expect(r.map((s) => s.bloques)).not.toContainEqual(["lun1", "lun1b"]);
    expect(r[0].bloques).toEqual(["lun1b", "mar1"]);
  });

  it("dos paralelos con un solo bloque útil no sugiere pares", () => {
    expect(sugerir({ lun1: ["a"] }, personas("A"), 2)).toEqual([]);
  });

  it("ignora votos de respuestas que ya no están", () => {
    const r = sugerir({ lun1: ["borrado"], mar1: ["ana"] }, personas("Ana"), 1);
    expect(r.map((s) => s.bloques)).toEqual([["mar1"]]);
  });
});

describe("seTopan", () => {
  it("solo el mismo día y con horarios que se cruzan", () => {
    expect(seTopan(LUN1, bloque("x", 1, "9:00", "10:00"))).toBe(true);
    expect(seTopan(LUN1, LUN2)).toBe(false);
    expect(seTopan(LUN1, MAR1)).toBe(false);
    // Uno termina justo cuando empieza el otro: no se topan.
    expect(seTopan(LUN1, bloque("y", 1, "09:25", "10:00"))).toBe(false);
  });
});

describe("textoCobertura", () => {
  it("muestra cubiertos, total y porcentaje redondeado", () => {
    expect(textoCobertura(11, 12)).toBe("11 de 12, 92 %");
    expect(textoCobertura(0, 0)).toBe("0 de 0, 0 %");
  });
});
