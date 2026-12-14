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
  it("si la asignación está completa, no trae planes", () => {
    const r = armarReporte(
      entrada({
        horarios: horarios.slice(1, 2),
        selecciones: [{ id: "ana", cantAyudantias: 1, horarios: ["mar"] }],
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
    expect(r.cuposCubiertos).toBe(1);
    expect(r.cuposTotales).toBe(1);
    expect(r.sinCubrir).toEqual([]);
    expect(r.incompletos).toEqual([]);
    expect([...r.predefinidos, ...r.propuestos, ...r.mixtos]).toEqual([]);
  });

  it("diagnostica los horarios sin cubrir y a los ayudantes incompletos", () => {
    const r = armarReporte(
      entrada({
        horarios,
        selecciones: [
          { id: "ana", cantAyudantias: 1, horarios: ["lun"] },
          { id: "beto", cantAyudantias: 1, horarios: ["mar"] },
          { id: "caro", cantAyudantias: 2, horarios: ["mar"] },
          { id: "dani", cantAyudantias: 1, horarios: [] },
        ],
        // Beto llegó primero a mar.
        previas: [{ idSeleccion: "beto", idHorario: "mar" }],
        registradas: ["ana", "beto", "caro"],
      }),
      { avisosVigentes: 2 },
    );
    expect(r.cuposCubiertos).toBe(2);
    const lun = r.sinCubrir.find((t) => t.idHorario === "lun")!;
    expect(lun).toMatchObject({ cupos: 2, faltan: 1, marcaron: 1, aqui: 1 });
    const vie = r.sinCubrir.find((t) => t.idHorario === "vie")!;
    expect(vie).toMatchObject({ cupos: 1, faltan: 1, marcaron: 0, aqui: 0 });
    // Primero quienes no tienen ninguna, de más a menos que les falta.
    expect(r.incompletos).toEqual([
      { idSeleccion: "caro", recibidas: 0, maximo: 2, registrada: true },
      { idSeleccion: "dani", recibidas: 0, maximo: 1, registrada: false },
    ]);
    expect(r.avisosVigentes).toBe(2);
  });

  it("trae planes de los tres tipos, que parten de la asignación actual", () => {
    // Ana está en lun; caro marcó lun y el bloque JUE. Vie no tiene a nadie.
    const r = armarReporte(
      entrada({
        horarios: [horarios[0], horarios[2]].map((h) => ({
          ...h,
          cantAyudantes: 1,
        })),
        selecciones: [
          { id: "ana", cantAyudantias: 1, horarios: ["lun"] },
          { id: "caro", cantAyudantias: 1, horarios: ["lun"] },
          { id: "dani", cantAyudantias: 1, horarios: ["lun"] },
        ],
        previas: [{ idSeleccion: "ana", idHorario: "lun" }],
      }),
      {
        bloquesPropuestos: [
          {
            idBloque: "JUE",
            ...franja(4, "08:15", "09:25"),
            selecciones: ["caro"],
          },
        ],
      },
    );
    // Sin cupo en vie que nadie marcó: va a lun (predefinido) o a JUE.
    expect(r.predefinidos[0]?.traslados).toEqual([
      { desde: "vie", hacia: { idHorario: "lun" }, cupos: 1 },
    ]);
    expect(r.propuestos[0]?.traslados).toEqual([
      { desde: "vie", hacia: { idBloque: "JUE" }, cupos: 1 },
    ]);
    expect(r.predefinidos.every((p) => p.faltan === 0)).toBe(true);
    // Hay un solo cupo que trasladar: no hay plan mixto.
    expect(r.mixtos).toEqual([]);
  });
});
