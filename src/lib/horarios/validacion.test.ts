import { describe, expect, it } from "vitest";
import {
  LARGO_MAXIMO_ETIQUETA,
  leerHorario,
  MAXIMO_AYUDANTES,
  postulantesSuficientes,
} from "./validacion";

function formulario(etiqueta: string, cantAyudantes: string) {
  const f = new FormData();
  f.set("etiqueta", etiqueta);
  f.set("cantAyudantes", cantAyudantes);
  return f;
}

describe("leerHorario", () => {
  it("acepta etiqueta y cantidad válidas", () => {
    const { datos, errores } = leerHorario(formulario(" Paralelo  1 ", " 2 "));
    expect(datos).toEqual({ etiqueta: "Paralelo 1", cantAyudantes: 2 });
    expect(errores).toEqual({});
  });

  it("la etiqueta es opcional", () => {
    expect(leerHorario(formulario("   ", "1")).datos.etiqueta).toBeNull();
  });

  it("exige al menos 1 ayudante y un entero", () => {
    for (const cantidad of ["0", "-1", "1.5", "", "dos"])
      expect(
        leerHorario(formulario("", cantidad)).errores.cantAyudantes,
      ).toBeDefined();
  });

  it("limita la cantidad y el largo de la etiqueta", () => {
    expect(
      leerHorario(formulario("", String(MAXIMO_AYUDANTES))).errores,
    ).toEqual({});
    expect(
      leerHorario(formulario("", String(MAXIMO_AYUDANTES + 1))).errores
        .cantAyudantes,
    ).toBeDefined();
    expect(
      leerHorario(formulario("x".repeat(LARGO_MAXIMO_ETIQUETA + 1), "1"))
        .errores.etiqueta,
    ).toBeDefined();
  });
});

describe("postulantesSuficientes", () => {
  it("compara los postulantes del bloque con el total de cupos", () => {
    expect(
      postulantesSuficientes({ horarios: 2, cupos: 3, postulantes: 3 }),
    ).toBe(true);
    expect(
      postulantesSuficientes({ horarios: 2, cupos: 3, postulantes: 2 }),
    ).toBe(false);
  });
});
