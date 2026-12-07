import { describe, expect, it } from "vitest";
import {
  errorNombre,
  esCodigo,
  esUuid,
  LARGO_MAXIMO_NOMBRE,
  normalizarCodigo,
  normalizarNombre,
} from "./validacion";

describe("normalizarCodigo y esCodigo", () => {
  it("acepta el código escrito con minúsculas, espacios o guiones", () => {
    for (const escrito of ["7f3a9c21", " 7F3A 9C21 ", "7f3a-9c21"]) {
      const codigo = normalizarCodigo(escrito);
      expect(codigo).toBe("7F3A9C21");
      expect(esCodigo(codigo)).toBe(true);
    }
  });

  it("rechaza códigos de otro largo o con letras fuera de A-F", () => {
    for (const escrito of ["", "7F3A9C2", "7F3A9C211", "DEMO2026", null])
      expect(esCodigo(normalizarCodigo(escrito))).toBe(false);
  });
});

describe("nombre de la asignación", () => {
  it("limpia espacios", () => {
    expect(normalizarNombre("  Cálculo   I ")).toBe("Cálculo I");
  });

  it("exige nombre y limita el largo", () => {
    expect(errorNombre("")).toBeDefined();
    expect(errorNombre("x".repeat(LARGO_MAXIMO_NOMBRE))).toBeUndefined();
    expect(errorNombre("x".repeat(LARGO_MAXIMO_NOMBRE + 1))).toBeDefined();
  });
});

describe("esUuid", () => {
  it("distingue ids válidos", () => {
    expect(esUuid("00000000-0000-4000-8000-000000000001")).toBe(true);
    expect(esUuid("no-es-un-id")).toBe(false);
    expect(esUuid(undefined)).toBe(false);
  });
});
