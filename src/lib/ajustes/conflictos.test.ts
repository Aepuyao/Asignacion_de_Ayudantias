import { describe, expect, it } from "vitest";
import {
  bloquea,
  claveExclusion,
  conflictosAlAgregar,
  cupoLleno,
  type HorarioAjuste,
} from "./conflictos";

const h = (
  id: string,
  idBloque: string,
  dia: number,
  inicio: string,
  termino: string,
  asignados: string[] = [],
  cupos = 1,
): HorarioAjuste => ({
  id,
  idBloque,
  dia,
  horaInicio: inicio,
  horaTermino: termino,
  cupos,
  asignados,
});

// Lunes: dos paralelos en el mismo bloque y un bloque propio que se solapa.
const p1 = h("p1", "lun-1", 1, "08:15", "09:25", ["ana"]);
const p2 = h("p2", "lun-1", 1, "08:15", "09:25");
const otro = h("otro", "lun-x", 1, "09:00", "10:00");
const martes = h("mar", "mar-1", 2, "08:15", "09:25", [], 2);
const todos = [p1, p2, otro, martes];

const ana = {
  idSeleccion: "ana",
  maximo: 2,
  disponibles: ["p1", "p2", "otro", "mar"],
};

describe("conflictosAlAgregar", () => {
  it("sin conflictos cuando está disponible y no choca", () => {
    expect(conflictosAlAgregar(martes, ana, todos)).toEqual([]);
  });

  it("bloquea otro horario del mismo bloque", () => {
    const c = conflictosAlAgregar(p2, ana, todos);
    expect(c).toContainEqual({ tipo: "mismo-bloque", idHorario: "p1" });
    expect(bloquea(c)).toBe(true);
  });

  it("advierte un solapamiento en otro bloque sin bloquear", () => {
    const c = conflictosAlAgregar(otro, ana, todos);
    expect(c).toEqual([{ tipo: "choque", idHorario: "p1" }]);
    expect(bloquea(c)).toBe(false);
  });

  it("advierte si no marcó el horario", () => {
    expect(
      conflictosAlAgregar(martes, { ...ana, disponibles: [] }, todos),
    ).toEqual([{ tipo: "no-disponible" }]);
  });

  it("advierte si ya llegó a su máximo", () => {
    expect(conflictosAlAgregar(martes, { ...ana, maximo: 1 }, todos)).toEqual([
      { tipo: "maximo", asignados: 1, maximo: 1 },
    ]);
  });

  it("advierte si el encargado la había quitado de ese horario", () => {
    expect(
      conflictosAlAgregar(
        martes,
        ana,
        todos,
        new Set([claveExclusion("ana", "mar")]),
      ),
    ).toEqual([{ tipo: "excluido" }]);
  });
});

describe("cupoLleno", () => {
  it("compara asignados con cupos", () => {
    expect(cupoLleno(p1)).toBe(true);
    expect(cupoLleno(martes)).toBe(false);
  });
});
