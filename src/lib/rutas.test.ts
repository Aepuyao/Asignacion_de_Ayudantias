import { describe, expect, it } from "vitest";
import { esRutaPublica, INICIO, rutaSiguiente } from "./rutas";

describe("esRutaPublica", () => {
  it("acepta inicio, ingreso, registro, recuperación, confirmación y encuestas", () => {
    for (const ruta of [
      "/",
      "/ingreso",
      "/registro",
      "/recuperar",
      "/auth/confirmar",
      "/auth/recuperar",
      "/encuesta/7F3A9C21",
    ])
      expect(esRutaPublica(ruta)).toBe(true);
  });

  it("rechaza las páginas privadas", () => {
    for (const ruta of [
      "/asignaciones",
      "/asignaciones/1",
      "/nueva-contrasena",
      "/ingresos",
      "/encuestas",
      "/encuestas/1",
    ])
      expect(esRutaPublica(ruta)).toBe(false);
  });
});

describe("rutaSiguiente", () => {
  it("devuelve rutas internas tal cual", () => {
    expect(rutaSiguiente("/asignaciones/abc?tab=horarios")).toBe(
      "/asignaciones/abc?tab=horarios",
    );
  });

  it("usa el inicio si el valor no sirve", () => {
    for (const valor of [
      null,
      "",
      "asignaciones",
      "https://otro.sitio",
      "//otro.sitio",
      "/\\otro.sitio",
      "/ingreso",
      "/registro?x=1",
    ])
      expect(rutaSiguiente(valor)).toBe(INICIO);
  });
});
