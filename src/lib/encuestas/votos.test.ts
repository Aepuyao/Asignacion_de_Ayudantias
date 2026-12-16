import { describe, expect, it } from "vitest";
import {
  alumnosQueVotaron,
  contarVotos,
  nivelCalor,
  quienesPueden,
  sinBloqueados,
  textoConteo,
} from "./votos";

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

describe("nivelCalor", () => {
  it("es 0 sin votos o sin respuestas", () => {
    expect(nivelCalor(0, 12)).toBe(0);
    expect(nivelCalor(0, 0)).toBe(0);
    expect(nivelCalor(3, 0)).toBe(0);
  });

  it("es proporcional a los votos respecto del total", () => {
    expect(nivelCalor(1, 12)).toBe(1);
    expect(nivelCalor(3, 12)).toBe(1); // 25 %
    expect(nivelCalor(4, 12)).toBe(2);
    expect(nivelCalor(6, 12)).toBe(2); // 50 %
    expect(nivelCalor(7, 12)).toBe(3);
    expect(nivelCalor(9, 12)).toBe(3); // 75 %
    expect(nivelCalor(10, 12)).toBe(4);
    expect(nivelCalor(12, 12)).toBe(4);
  });

  it("un solo voto entre muchos igual se nota", () => {
    expect(nivelCalor(1, 300)).toBe(1);
  });

  it("no pasa de 4 aunque los datos vengan desfasados", () => {
    expect(nivelCalor(13, 12)).toBe(4);
  });
});

describe("textoConteo", () => {
  it("muestra votos y total", () => {
    expect(textoConteo(7, 12)).toBe("7 de 12");
  });
});

describe("quienesPueden", () => {
  const respuestas = [
    { id: "luis", nombre: "Luis" },
    { id: "ana", nombre: "Ana" },
    { id: "juan", nombre: "Juan" },
  ];

  it("separa a quienes marcaron el bloque, ordenados por nombre", () => {
    const r = quienesPueden(votos, respuestas, "lun-1");
    expect(r.pueden.map((p) => p.nombre)).toEqual(["Ana", "Juan"]);
    expect(r.noPueden.map((p) => p.nombre)).toEqual(["Luis"]);
  });

  it("si nadie marcó el bloque, nadie puede", () => {
    const r = quienesPueden(votos, respuestas, "mie-1");
    expect(r.pueden).toEqual([]);
    expect(r.noPueden).toHaveLength(3);
  });
});
