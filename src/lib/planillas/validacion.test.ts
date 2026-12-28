import { describe, expect, it } from "vitest";
import {
  bloqueQueSeTopa,
  cambiaHorario,
  describirUso,
  leerBloque,
  normalizarHora,
} from "./validacion";

function formulario(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const BLOQUES = [
  { id: "a", dia: 1, horaInicio: "08:15:00", horaTermino: "09:25:00" },
  { id: "b", dia: 1, horaInicio: "09:40:00", horaTermino: "10:50:00" },
  { id: "c", dia: 2, horaInicio: "08:15:00", horaTermino: "09:25:00" },
];

describe("normalizarHora", () => {
  it("acepta horas con o sin cero inicial y segundos", () => {
    expect(normalizarHora("8:15")).toBe("08:15");
    expect(normalizarHora("08:15")).toBe("08:15");
    expect(normalizarHora("08:15:00")).toBe("08:15");
    expect(normalizarHora(" 23:59 ")).toBe("23:59");
  });

  it("rechaza horas no válidas", () => {
    expect(normalizarHora("24:00")).toBeNull();
    expect(normalizarHora("8:60")).toBeNull();
    expect(normalizarHora("")).toBeNull();
    expect(normalizarHora("08:15:30")).toBeNull();
    expect(normalizarHora(null)).toBeNull();
  });
});

describe("leerBloque", () => {
  it("lee un bloque válido y limpia la etiqueta", () => {
    const { datos, errores } = leerBloque(
      formulario({
        dia: "3",
        horaInicio: "8:15",
        horaTermino: "09:25",
        etiqueta: "  1-2   A ",
      }),
    );
    expect(errores).toEqual({});
    expect(datos).toEqual({
      dia: 3,
      horaInicio: "08:15",
      horaTermino: "09:25",
      etiqueta: "1-2 A",
    });
  });

  it("deja la etiqueta vacía como null", () => {
    const { datos } = leerBloque(
      formulario({ dia: "1", horaInicio: "10:00", horaTermino: "11:00" }),
    );
    expect(datos.etiqueta).toBeNull();
  });

  it("exige día, horas y término después del inicio", () => {
    expect(
      leerBloque(formulario({ dia: "8", horaInicio: "", horaTermino: "x" }))
        .errores,
    ).toEqual({
      dia: "Elige un día.",
      horaInicio: "Escribe una hora de inicio.",
      horaTermino: "Escribe una hora de término.",
    });
    expect(
      leerBloque(
        formulario({ dia: "1", horaInicio: "10:00", horaTermino: "10:00" }),
      ).errores.horaTermino,
    ).toBe("Debe ser después de la hora de inicio.");
  });

  it("limita el largo de la etiqueta", () => {
    expect(
      leerBloque(
        formulario({
          dia: "1",
          horaInicio: "10:00",
          horaTermino: "11:00",
          etiqueta: "x".repeat(21),
        }),
      ).errores.etiqueta,
    ).toBeDefined();
  });
});

describe("bloqueQueSeTopa", () => {
  it("encuentra el bloque del mismo día que se cruza", () => {
    expect(
      bloqueQueSeTopa(
        { dia: 1, horaInicio: "09:00", horaTermino: "10:00" },
        BLOQUES,
      )?.id,
    ).toBe("a");
  });

  it("no cuenta bloques que solo se tocan ni de otros días", () => {
    expect(
      bloqueQueSeTopa(
        { dia: 1, horaInicio: "09:25", horaTermino: "09:40" },
        BLOQUES,
      ),
    ).toBeUndefined();
    expect(
      bloqueQueSeTopa(
        { dia: 3, horaInicio: "08:15", horaTermino: "09:25" },
        BLOQUES,
      ),
    ).toBeUndefined();
  });

  it("no cuenta el bloque que se está editando", () => {
    expect(
      bloqueQueSeTopa(
        { dia: 1, horaInicio: "08:00", horaTermino: "09:30" },
        BLOQUES,
        "a",
      ),
    ).toBeUndefined();
  });
});

describe("cambiaHorario", () => {
  it("distingue cambiar la etiqueta de cambiar el horario", () => {
    expect(
      cambiaHorario(BLOQUES[0], {
        dia: 1,
        horaInicio: "08:15",
        horaTermino: "09:25",
      }),
    ).toBe(false);
    expect(
      cambiaHorario(BLOQUES[0], {
        dia: 1,
        horaInicio: "08:15",
        horaTermino: "09:30",
      }),
    ).toBe(true);
    expect(
      cambiaHorario(BLOQUES[0], {
        dia: 2,
        horaInicio: "08:15",
        horaTermino: "09:25",
      }),
    ).toBe(true);
  });
});

describe("describirUso", () => {
  it("nombra las marcas y los votos", () => {
    expect(describirUso({ horarios: 0, marcas: 0, votos: 0 })).toBe("");
    expect(describirUso({ horarios: 0, marcas: 1, votos: 0 })).toBe(
      "1 marca de disponibilidad",
    );
    expect(describirUso({ horarios: 0, marcas: 3, votos: 5 })).toBe(
      "3 marcas de disponibilidad y 5 votos de encuestas",
    );
  });
});
