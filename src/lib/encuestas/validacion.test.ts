import { describe, expect, it } from "vitest";
import {
  errorNombreAlumno,
  LARGO_MAXIMO_NOMBRE_ALUMNO,
  MAXIMO_BLOQUES,
  nombreCookie,
  normalizarBloques,
  normalizarNombre,
} from "./validacion";

const ID = "00000000-0000-4000-8000-000000000001";
const OTRO = "00000000-0000-4000-8000-000000000002";

describe("nombre del alumno", () => {
  it("limpia espacios", () => {
    expect(normalizarNombre("  Juan   Pérez ")).toBe("Juan Pérez");
  });

  it("es obligatorio", () => {
    expect(errorNombreAlumno(normalizarNombre("   "))).toBeDefined();
  });

  it("acepta hasta el largo máximo", () => {
    expect(
      errorNombreAlumno("x".repeat(LARGO_MAXIMO_NOMBRE_ALUMNO)),
    ).toBeUndefined();
    expect(
      errorNombreAlumno("x".repeat(LARGO_MAXIMO_NOMBRE_ALUMNO + 1)),
    ).toBeDefined();
  });
});

describe("normalizarBloques", () => {
  it("quita repetidos sin importar mayúsculas", () => {
    expect(normalizarBloques([ID, ID.toUpperCase(), OTRO])).toEqual([ID, OTRO]);
  });

  it("acepta una respuesta sin bloques", () => {
    expect(normalizarBloques([])).toEqual([]);
  });

  it("rechaza ids que no son uuid o que no vienen en una lista", () => {
    expect(normalizarBloques([ID, "no-es-un-id"])).toBeNull();
    expect(normalizarBloques([ID, 3])).toBeNull();
    expect(normalizarBloques(ID)).toBeNull();
    expect(normalizarBloques(undefined)).toBeNull();
  });

  it("rechaza más bloques que el máximo", () => {
    expect(
      normalizarBloques(Array.from({ length: MAXIMO_BLOQUES + 1 }, () => ID)),
    ).toBeNull();
  });
});

describe("nombreCookie", () => {
  it("es distinta para cada encuesta", () => {
    expect(nombreCookie("7F3A9C21")).not.toBe(nombreCookie("0A1B2C3D"));
  });
});
