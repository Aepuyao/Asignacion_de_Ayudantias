import { describe, expect, it } from "vitest";
import type { EntradaEnLinea } from "./en-linea";
import { armarReporte } from "./reporte";

const franja = (dia: number, inicio: string, termino: string) => ({
  dia,
  horaInicio: inicio,
  horaTermino: termino,
});

function entrada(parcial: Partial<EntradaEnLinea>): EntradaEnLinea {
  return {
    version: 0,
    miSeleccion: null,
    misExcluidos: [],
    horarios: [],
    selecciones: [],
    fijas: [],
    previas: [],
    registradas: [],
    excluidos: new Map(),
    ...parcial,
  };
}

const horarios = [
  {
    id: "lun",
    idBloque: "LUN",
    ...franja(1, "08:15", "09:25"),
    cantAyudantes: 2,
  },
  {
    id: "mar",
    idBloque: "MAR",
    ...franja(2, "08:15", "09:25"),
    cantAyudantes: 1,
  },
  {
    id: "vie",
    idBloque: "VIE",
    ...franja(5, "08:15", "09:25"),
    cantAyudantes: 1,
  },
];

describe("armarReporte", () => {
  it("sin cupos libres no hay tarjetas", () => {
    const r = armarReporte(
      entrada({
        horarios: horarios.slice(1, 2),
        selecciones: [{ id: "ana", cantAyudantias: 1, horarios: ["mar"] }],
      }),
    );
    expect(r.cuposCubiertos).toBe(1);
    expect(r.cuposTotales).toBe(1);
    expect(r.tarjetas).toEqual([]);
  });

  it("diagnostica y propone para cada horario sin cubrir", () => {
    const r = armarReporte(
      entrada({
        horarios,
        selecciones: [
          { id: "ana", cantAyudantias: 1, horarios: ["lun"] },
          { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
          { id: "caro", cantAyudantias: 2, horarios: ["mar"] },
        ],
      }),
    );
    expect(r.cuposCubiertos).toBe(2);
    // Beto o Caro toma mar: en ambos casos faltan 2 ayudantías por asignar.
    expect(r.conCapacidad.ayudantias).toBe(2);
    const lun = r.tarjetas.find((t) => t.idHorario === "lun")!;
    expect(lun).toMatchObject({ cupos: 2, faltan: 1, marcaron: 1, aqui: 1 });
    const vie = r.tarjetas.find((t) => t.idHorario === "vie")!;
    expect(vie).toMatchObject({ cupos: 1, faltan: 1, marcaron: 0, aqui: 0 });
    // Hay gente con capacidad libre en mar: se puede traspasar el cupo ahí.
    expect(lun.propuestas.map((p) => p.tipo)).toContain("traspasar");
    expect(lun.propuestas.at(-1)?.tipo).toBe("bajarCupo");
  });

  it("no propone volver a poner a alguien donde el encargado lo sacó", () => {
    const datos = entrada({
      horarios: horarios.slice(2),
      selecciones: [{ id: "ana", cantAyudantias: 1, horarios: [] }],
    });
    const sin = armarReporte(datos);
    expect(
      sin.tarjetas[0].propuestas.some(
        (p) => p.tipo === "fueraDeDisponibilidad" && p.idSeleccion === "ana",
      ),
    ).toBe(true);
    const con = armarReporte(datos, { exclusiones: new Set(["ana|vie"]) });
    expect(
      con.tarjetas[0].propuestas.some(
        (p) => p.tipo === "fueraDeDisponibilidad",
      ),
    ).toBe(false);
  });

  it("usa los bloques propuestos por postulantes", () => {
    const r = armarReporte(
      entrada({
        horarios: horarios.slice(2),
        selecciones: [{ id: "ana", cantAyudantias: 1, horarios: [] }],
      }),
      {
        bloquesPropuestos: [
          {
            idBloque: "JUE",
            ...franja(4, "08:15", "09:25"),
            selecciones: ["ana"],
          },
        ],
      },
    );
    expect(r.tarjetas[0].propuestas).toContainEqual(
      expect.objectContaining({ tipo: "bloquePropuesto", idBloque: "JUE" }),
    );
  });
});
