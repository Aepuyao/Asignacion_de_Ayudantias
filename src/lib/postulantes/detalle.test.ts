import { describe, expect, it } from "vitest";
import { armarDetalle } from "./detalle";

const BLOQUES = [
  {
    id: "mie12",
    dia: 3,
    horaInicio: "08:15:00",
    horaTermino: "09:25:00",
    etiqueta: "1-2",
  },
  {
    id: "lun34",
    dia: 1,
    horaInicio: "09:40:00",
    horaTermino: "10:50:00",
    etiqueta: "3-4",
  },
  {
    id: "lun12",
    dia: 1,
    horaInicio: "08:15:00",
    horaTermino: "09:25:00",
    etiqueta: "1-2",
  },
  {
    id: "mar12",
    dia: 2,
    horaInicio: "08:15:00",
    horaTermino: "09:25:00",
    etiqueta: "1-2",
  },
  {
    id: "vie12",
    dia: 5,
    horaInicio: "08:15:00",
    horaTermino: "09:25:00",
    etiqueta: "1-2",
  },
];

const HORARIOS = [
  { id: "h1", idBloque: "lun12", etiqueta: "Paralelo 2" },
  { id: "h2", idBloque: "lun12", etiqueta: "Paralelo 1" },
  { id: "h3", idBloque: "mar12", etiqueta: null },
  { id: "h4", idBloque: "vie12", etiqueta: "Paralelo 3" },
];

describe("armarDetalle", () => {
  it("ordena por día y hora y muestra cada bloque una vez", () => {
    const r = armarDetalle(
      BLOQUES,
      new Set(["mie12", "lun34", "lun12", "mar12"]),
      HORARIOS,
      [],
    );
    expect(r.bloques.map((b) => b.id)).toEqual([
      "lun12",
      "lun34",
      "mar12",
      "mie12",
    ]);
    // lun12 tiene dos horarios, pero aparece una sola vez.
    expect(r.bloques.filter((b) => b.id === "lun12")).toHaveLength(1);
  });

  it("distingue bloques con horarios de los propuestos", () => {
    const r = armarDetalle(
      BLOQUES,
      new Set(["lun12", "lun34", "mie12"]),
      HORARIOS,
      [],
    );
    expect(r.conHorarios).toBe(1);
    expect(r.propuestos).toBe(2);
    expect(r.bloques.find((b) => b.id === "lun34")?.conHorarios).toBe(false);
  });

  it("marca los horarios en que quedó, también fuera de su disponibilidad", () => {
    const r = armarDetalle(BLOQUES, new Set(["lun12", "mar12"]), HORARIOS, [
      { idHorario: "h1", manual: false },
      { idHorario: "h4", manual: true },
    ]);
    expect(r.asignadas).toBe(2);
    expect(r.bloques.find((b) => b.id === "lun12")?.asignado).toEqual([
      { etiqueta: "Paralelo 2", manual: false },
    ]);
    const vie = r.bloques.find((b) => b.id === "vie12");
    expect(vie).toMatchObject({
      marcado: false,
      asignado: [{ etiqueta: "Paralelo 3", manual: true }],
    });
    // Un bloque asignado que no marcó no cuenta como disponibilidad.
    expect(r.conHorarios).toBe(2);
  });

  it("sin respuesta, no hay bloques", () => {
    const r = armarDetalle(BLOQUES, new Set(), HORARIOS, []);
    expect(r).toEqual({
      bloques: [],
      conHorarios: 0,
      propuestos: 0,
      asignadas: 0,
    });
  });
});
