import { describe, expect, it } from "vitest";
import { calcularCobertura } from "./cobertura";

describe("calcularCobertura", () => {
  it("calcula el porcentaje y los cupos que faltan", () => {
    expect(calcularCobertura(17, 20)).toEqual({
      cubiertos: 17,
      totales: 20,
      faltan: 3,
      porcentaje: 85,
      completa: false,
      sinCupos: false,
    });
  });

  it("no anuncia 100 % si falta un cupo", () => {
    const c = calcularCobertura(199, 200);
    expect(c.porcentaje).toBe(99);
    expect(c.completa).toBe(false);
  });

  it("al cubrir todo está completa", () => {
    expect(calcularCobertura(20, 20)).toMatchObject({
      porcentaje: 100,
      completa: true,
      faltan: 0,
    });
  });

  it("sin cupos no está completa", () => {
    expect(calcularCobertura(0, 0)).toMatchObject({
      porcentaje: 0,
      completa: false,
      sinCupos: true,
    });
  });

  it("acota valores fuera de rango", () => {
    expect(calcularCobertura(5, 3)).toMatchObject({
      cubiertos: 3,
      porcentaje: 100,
      completa: true,
    });
    expect(calcularCobertura(-1, 4).cubiertos).toBe(0);
  });
});
