import { describe, expect, it } from "vitest";
import { desdeCampoFecha, paraCampoFecha } from "./fechas";

describe("desdeCampoFecha", () => {
  it("lee la hora en Chile, en verano (UTC-3) y en invierno (UTC-4)", () => {
    expect(desdeCampoFecha("2026-12-20T23:59")).toBe(
      "2026-12-21T02:59:00.000Z",
    );
    expect(desdeCampoFecha("2026-07-10T09:00")).toBe(
      "2026-07-10T13:00:00.000Z",
    );
  });

  it("es el inverso de paraCampoFecha", () => {
    for (const valor of [
      "2026-01-01T00:00",
      "2026-04-04T23:30",
      "2026-09-06T12:15",
      "2026-12-31T23:59",
    ])
      expect(paraCampoFecha(desdeCampoFecha(valor)!)).toBe(valor);
  });

  it("rechaza textos que no son fechas", () => {
    expect(desdeCampoFecha("")).toBeNull();
    expect(desdeCampoFecha("2026-12-20")).toBeNull();
    expect(desdeCampoFecha("2026-02-30T10:00")).toBeNull();
    expect(desdeCampoFecha("mañana")).toBeNull();
  });
});
