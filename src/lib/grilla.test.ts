import { describe, expect, it } from "vitest";
import {
  armarGrilla,
  bloquesEnRectangulo,
  formatoHora,
  moverFoco,
  primeraCelda,
  rangoHoras,
  type BloqueGrilla,
} from "./grilla";

// Planilla USM reducida: 3 bloques por día de lunes a viernes, sin el 7-8
// los martes y jueves.
const HORAS: [string, string, string][] = [
  ["1-2", "08:15:00", "09:25:00"],
  ["7-8", "12:30:00", "13:40:00"],
  ["9-10", "14:40:00", "15:50:00"],
];
const BLOQUES: BloqueGrilla[] = [1, 2, 3, 4, 5].flatMap((dia) =>
  HORAS.filter(([e]) => !(e === "7-8" && (dia === 2 || dia === 4))).map(
    ([etiqueta, horaInicio, horaTermino]) => ({
      id: `${dia}-${etiqueta}`,
      dia,
      horaInicio,
      horaTermino,
      etiqueta,
    }),
  ),
);

describe("formato de horas", () => {
  it("quita ceros y segundos", () => {
    expect(formatoHora("08:15:00")).toBe("8:15");
    expect(rangoHoras("08:15", "09:25:00")).toBe("8:15–9:25");
  });
});

describe("armarGrilla", () => {
  const grilla = armarGrilla([...BLOQUES].reverse());

  it("ordena filas por hora y columnas de lunes a viernes", () => {
    expect(grilla.dias).toEqual([1, 2, 3, 4, 5]);
    expect(grilla.filas.map((f) => f.etiqueta)).toEqual(["1-2", "7-8", "9-10"]);
  });

  it("deja huecos donde un día no tiene el bloque", () => {
    expect(grilla.filas[1].celdas.map((b) => b?.id ?? null)).toEqual([
      "1-7-8",
      null,
      "3-7-8",
      null,
      "5-7-8",
    ]);
  });

  it("agrega columnas para días fuera de lunes a viernes", () => {
    const sabado = { ...BLOQUES[0], id: "sab", dia: 6 };
    expect(armarGrilla([...BLOQUES, sabado]).dias).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("une horas escritas con y sin segundos o cero inicial", () => {
    const g = armarGrilla([
      {
        id: "a",
        dia: 1,
        horaInicio: "8:15",
        horaTermino: "9:25",
        etiqueta: null,
      },
      {
        id: "b",
        dia: 2,
        horaInicio: "08:15:00",
        horaTermino: "09:25:00",
        etiqueta: null,
      },
    ]);
    expect(g.filas).toHaveLength(1);
  });

  it("no pone etiqueta a la fila si los días no coinciden", () => {
    const g = armarGrilla([
      { ...BLOQUES[0], etiqueta: "A" },
      { ...BLOQUES[3], etiqueta: "B" },
    ]);
    expect(g.filas[0].etiqueta).toBeNull();
  });
});

describe("bloquesEnRectangulo", () => {
  const grilla = armarGrilla(BLOQUES);

  it("incluye el rectángulo en cualquier dirección y salta huecos", () => {
    const ids = (a: [number, number], b: [number, number]) =>
      bloquesEnRectangulo(
        grilla,
        { fila: a[0], columna: a[1] },
        { fila: b[0], columna: b[1] },
      )
        .map((x) => x.id)
        .sort();
    const esperado = ["1-1-2", "1-7-8", "2-1-2"].sort();
    expect(ids([0, 0], [1, 1])).toEqual(esperado);
    expect(ids([1, 1], [0, 0])).toEqual(esperado);
  });

  it("descarta los bloques deshabilitados", () => {
    const r = bloquesEnRectangulo(
      grilla,
      { fila: 0, columna: 0 },
      { fila: 0, columna: 4 },
      (b) => b.dia !== 3,
    );
    expect(r.map((b) => b.dia)).toEqual([1, 2, 4, 5]);
  });
});

describe("moverFoco", () => {
  const grilla = armarGrilla(BLOQUES);

  it("salta los huecos hacia abajo y hacia los lados", () => {
    // Martes 1-2 → abajo salta el 7-8 libre y llega al 9-10.
    expect(moverFoco(grilla, { fila: 0, columna: 1 }, "abajo")).toEqual({
      fila: 2,
      columna: 1,
    });
    // Lunes 7-8 → derecha salta el martes libre y llega al miércoles.
    expect(moverFoco(grilla, { fila: 1, columna: 0 }, "derecha")).toEqual({
      fila: 1,
      columna: 2,
    });
  });

  it("se queda en el borde", () => {
    const esquina = { fila: 0, columna: 0 };
    expect(moverFoco(grilla, esquina, "arriba")).toEqual(esquina);
    expect(moverFoco(grilla, esquina, "izquierda")).toEqual(esquina);
  });

  it("no sale de las columnas visibles (celular)", () => {
    expect(moverFoco(grilla, { fila: 0, columna: 2 }, "derecha", [2])).toEqual({
      fila: 0,
      columna: 2,
    });
  });

  it("primeraCelda encuentra la primera con bloque", () => {
    expect(primeraCelda(grilla, [1])).toEqual({ fila: 0, columna: 1 });
    expect(primeraCelda(armarGrilla([]))).toBeNull();
  });
});
