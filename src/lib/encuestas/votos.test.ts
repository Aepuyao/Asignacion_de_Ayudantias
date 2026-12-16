import { describe, expect, it } from "vitest";
import { alumnosQueVotaron, contarVotos, sinBloqueados } from "./votos";

const votos = [
  { idRespuesta: "juan", idBloque: "lun-1" },
  { idRespuesta: "juan", idBloque: "lun-2" },
  { idRespuesta: "ana", idBloque: "lun-1" },
  { idRespuesta: "ana", idBloque: "mar-1" },
  { idRespuesta: "luis", idBloque: "lun-2" },
];

describe("contarVotos", () => {
  it("cuenta los votos de cada bloque", () => {
    const cuenta = contarVotos(votos, new Set());
    expect(cuenta.get("lun-1")).toBe(2);
    expect(cuenta.get("lun-2")).toBe(2);
    expect(cuenta.get("mar-1")).toBe(1);
    expect(cuenta.get("mie-1")).toBeUndefined();
  });

  it("no cuenta los bloques bloqueados", () => {
    const cuenta = contarVotos(votos, new Set(["lun-1"]));
    expect(cuenta.has("lun-1")).toBe(false);
    expect(cuenta.get("lun-2")).toBe(2);
  });

  it("al desbloquear, los votos vuelven a contar", () => {
    expect(contarVotos(votos, new Set(["lun-1"])).get("lun-1")).toBeUndefined();
    expect(contarVotos(votos, new Set()).get("lun-1")).toBe(2);
  });
});

describe("alumnosQueVotaron", () => {
  it("cuenta alumnos distintos, no votos", () => {
    // Juan votó los dos bloques, pero es un solo alumno.
    expect(alumnosQueVotaron(votos, ["lun-1", "lun-2"])).toBe(3);
    expect(alumnosQueVotaron(votos, ["lun-1"])).toBe(2);
  });

  it("es cero si nadie votó esos bloques", () => {
    expect(alumnosQueVotaron(votos, ["mie-1"])).toBe(0);
    expect(alumnosQueVotaron(votos, [])).toBe(0);
  });
});

describe("sinBloqueados", () => {
  it("quita de la respuesta los bloques bloqueados", () => {
    expect(sinBloqueados(["lun-1", "lun-2"], new Set(["lun-1"]))).toEqual([
      "lun-2",
    ]);
  });
});
