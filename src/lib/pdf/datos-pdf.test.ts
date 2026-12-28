import { describe, expect, it } from "vitest";
import type { CargaAyudante, HorarioResultado } from "../resultados/datos";
import { armarDatosPdf, nombreArchivoPdf } from "./datos-pdf";

const HORARIOS: HorarioResultado[] = [
  {
    id: "h1",
    idBloque: "b1",
    dia: 1,
    horaInicio: "08:15:00",
    horaTermino: "09:25:00",
    bloque: "1-2",
    etiqueta: "Paralelo 1",
    cupos: 2,
    asignados: [
      {
        idSeleccion: "s1",
        nombre: "Ana",
        email: "ana@x.cl",
        origen: "automatica",
      },
      { idSeleccion: "s2", nombre: "", email: "beto@x.cl", origen: "manual" },
    ],
  },
  {
    id: "h2",
    idBloque: "b2",
    dia: 3,
    horaInicio: "14:40:00",
    horaTermino: "15:50:00",
    bloque: null,
    etiqueta: null,
    cupos: 2,
    asignados: [],
  },
];

const CARGA: CargaAyudante[] = [
  {
    idSeleccion: "s1",
    nombre: "Ana",
    email: "ana@x.cl",
    asignados: 1,
    maximo: 2,
    disponibles: [],
  },
  {
    idSeleccion: "s2",
    nombre: "",
    email: "beto@x.cl",
    asignados: 1,
    maximo: 1,
    disponibles: [],
  },
  {
    idSeleccion: "s3",
    nombre: "Carla",
    email: "carla@x.cl",
    asignados: 0,
    maximo: 1,
    disponibles: [],
  },
];

describe("armarDatosPdf", () => {
  const base = {
    asignacion: "Cálculo I",
    planilla: "USM",
    ahora: "28 dic, 15:00",
    horarios: HORARIOS,
    carga: CARGA,
  };

  it("arma una fila por horario con nombres y cupos", () => {
    const d = armarDatosPdf({ ...base, guardadaEn: "28 dic, 14:30" });
    expect(d.filas).toEqual([
      {
        dia: "Lunes",
        horas: "8:15–9:25",
        bloque: "1-2",
        horario: "Paralelo 1",
        cupos: "2/2",
        ayudantes: ["Ana", "beto@x.cl (manual)"],
        faltan: 0,
      },
      {
        dia: "Miércoles",
        horas: "14:40–15:50",
        bloque: "",
        horario: "Sin etiqueta",
        cupos: "0/2",
        ayudantes: [],
        faltan: 2,
      },
    ]);
  });

  it("calcula la cobertura y quiénes quedaron sin ayudantía", () => {
    const d = armarDatosPdf({ ...base, guardadaEn: "28 dic, 14:30" });
    expect(d.cobertura).toMatchObject({
      cubiertos: 2,
      totales: 4,
      porcentaje: 50,
    });
    expect(d.sinAyudantia).toEqual(["Carla"]);
    expect(d.ayudantes[1]).toEqual({
      nombre: "beto@x.cl",
      asignadas: 1,
      maximo: 1,
    });
    expect(d.estado).toBe("Guardada el 28 dic, 14:30");
    expect(d.tentativa).toBe(false);
  });

  it("sin guardar, es tentativa", () => {
    const d = armarDatosPdf({ ...base, guardadaEn: null });
    expect(d.tentativa).toBe(true);
    expect(d.estado).toMatch(/^Tentativa/);
  });
});

describe("nombreArchivoPdf", () => {
  it("quita tildes y símbolos", () => {
    expect(nombreArchivoPdf("Ayudantías Cálculo I (2027)")).toBe(
      "asignacion-ayudantias-calculo-i-2027.pdf",
    );
    expect(nombreArchivoPdf("¡¡¡")).toBe("asignacion-ayudantias.pdf");
  });
});
