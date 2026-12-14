import { describe, expect, it } from "vitest";
import type { Reporte, TarjetaReporte } from "../asignacion/reporte";
import { armarVista, diagnosticar, nombreFranja, type Nombres } from "./vista";

const tarjeta = (t: Partial<TarjetaReporte>): TarjetaReporte => ({
  idHorario: "vie",
  cupos: 2,
  faltan: 1,
  marcaron: 0,
  aqui: 0,
  propuestas: [],
  ...t,
});

const nombres: Nombres = {
  horarios: new Map([
    [
      "vie",
      { dia: 5, horaInicio: "17:00", horaTermino: "18:10", etiqueta: "P1" },
    ],
    ["lun", { dia: 1, horaInicio: "08:15", horaTermino: "09:25" }],
  ]),
  bloques: new Map([
    ["JUE", { dia: 4, horaInicio: "14:00", horaTermino: "15:10" }],
  ]),
  personas: new Map([
    ["ana", "Ana"],
    ["beto", "Beto"],
  ]),
};

describe("diagnosticar", () => {
  it("explica por qué quedó sin cubrir", () => {
    expect(diagnosticar(tarjeta({}))).toBe(
      "Necesita 2 ayudantes, pero nadie lo marcó.",
    );
    expect(diagnosticar(tarjeta({ marcaron: 1, aqui: 1 }))).toBe(
      "Necesita 2 ayudantes, pero solo 1 persona lo marcó y ya está aquí.",
    );
    expect(diagnosticar(tarjeta({ marcaron: 3, aqui: 1 }))).toMatch(
      /lo marcaron 3 personas, pero 2 no pueden tomarlo/,
    );
  });
});

describe("armarVista", () => {
  const base: Reporte = {
    cuposCubiertos: 3,
    cuposTotales: 4,
    conCapacidad: { personas: 1, ayudantias: 1 },
    tarjetas: [],
  };

  it("indica cuando está completa y no muestra propuestas", () => {
    const v = armarVista(
      { ...base, cuposCubiertos: 4, tarjetas: [tarjeta({})] },
      nombres,
    );
    expect(v.completo).toBe(true);
    expect(v.tarjetas).toEqual([]);
    expect(v.resumen).toMatch(/Todos los cupos/);
  });

  it("redacta cada propuesta con sus movimientos y su acción", () => {
    const cobertura = { cuposCubiertos: 4, cuposTotales: 4 };
    const v = armarVista(
      {
        ...base,
        tarjetas: [
          tarjeta({
            propuestas: [
              {
                tipo: "traspasar",
                hacia: "lun",
                movimientos: [
                  { idSeleccion: "ana", desde: null, hacia: "lun" },
                ],
                cobertura,
              },
              {
                tipo: "bloquePropuesto",
                idBloque: "JUE",
                postulantes: 2,
                movimientos: [
                  { idSeleccion: "beto", desde: "lun", hacia: null },
                ],
                cobertura,
              },
              {
                tipo: "fueraDeDisponibilidad",
                idSeleccion: "ana",
                movimientos: [
                  {
                    idSeleccion: "ana",
                    desde: "lun",
                    hacia: "vie",
                    fueraDeDisponibilidad: true,
                  },
                ],
                cobertura,
              },
              {
                tipo: "avisar",
                personas: [{ idSeleccion: "beto", bloques: ["JUE"] }],
              },
              {
                tipo: "bajarCupo",
                cobertura: { cuposCubiertos: 3, cuposTotales: 3 },
              },
            ],
          }),
        ],
      },
      nombres,
    );
    expect(v.resumen).toMatch(/^Faltan 1 ayudante en 1 horario/);
    const [t] = v.tarjetas;
    expect(t.titulo).toBe("Vie 17:00–18:10 (P1)");
    const [traspasar, bloque, fuera, avisar, bajar] = t.propuestas;
    expect(traspasar.titulo).toBe(
      `Pasar el cupo a ${nombreFranja(nombres.horarios.get("lun"))}`,
    );
    expect(traspasar.detalle).toEqual([
      `Ana toma ${nombreFranja(nombres.horarios.get("lun"))}`,
    ]);
    expect(traspasar.cobertura).toBe("Quedarían 4 de 4 cupos cubiertos");
    expect(traspasar.accion).toEqual({
      tipo: "traspasar",
      desde: "vie",
      hacia: "lun",
    });
    expect(bloque.detalle[1]).toMatch(
      /^Beto pasa de Lun 8:15–9:25 al horario nuevo$/,
    );
    expect(bloque.accion).toEqual({
      tipo: "bloquePropuesto",
      desde: "vie",
      idBloque: "JUE",
    });
    expect(fuera.titulo).toBe("Asignar a Ana aunque no marcó este horario");
    expect(fuera.detalle[0]).toMatch(/\(no lo marcó\)$/);
    expect(avisar.detalle[0]).toMatch(/^Beto: Jue 14:00–15:10$/);
    expect(avisar.cobertura).toBeNull();
    expect(bajar.titulo).toBe("Bajar el cupo a 1");
    expect(bajar.accion).toEqual({ tipo: "bajarCupo", idHorario: "vie" });
  });
});
