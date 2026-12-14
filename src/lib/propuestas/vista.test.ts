import { describe, expect, it } from "vitest";
import type { Diagnostico, Reporte } from "../asignacion/reporte";
import { armarVista, diagnosticar, nombreFranja, type Nombres } from "./vista";

const tarjeta = (t: Partial<Diagnostico>): Diagnostico => ({
  idHorario: "vie",
  cupos: 2,
  faltan: 1,
  marcaron: 0,
  aqui: 0,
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
  const cobertura = { cuposCubiertos: 4, cuposTotales: 4 };
  const base: Reporte = {
    cuposCubiertos: 3,
    cuposTotales: 4,
    sinCubrir: [tarjeta({})],
    incompletos: [
      { idSeleccion: "ana", recibidas: 0, maximo: 2, registrada: false },
      { idSeleccion: "beto", recibidas: 1, maximo: 2, registrada: true },
    ],
    predefinidos: [
      {
        tipo: "predefinidos",
        traslados: [{ desde: "vie", hacia: { idHorario: "lun" }, cupos: 1 }],
        movimientos: [
          { idSeleccion: "ana", desde: null, hacia: { idHorario: "lun" } },
        ],
        cobertura,
        faltan: 0,
      },
    ],
    propuestos: [
      {
        tipo: "propuestos",
        traslados: [{ desde: "vie", hacia: { idBloque: "JUE" }, cupos: 2 }],
        movimientos: [
          { idSeleccion: "beto", desde: "lun", hacia: { idBloque: "JUE" } },
        ],
        cobertura: { cuposCubiertos: 3, cuposTotales: 4 },
        faltan: 1,
      },
    ],
    mixtos: [],
    avisosVigentes: 0,
  };

  it("indica cuando está completa y no muestra planes", () => {
    const v = armarVista(
      { ...base, cuposCubiertos: 4, sinCubrir: [] },
      nombres,
    );
    expect(v.completo).toBe(true);
    expect(v.resumen).toMatch(/^La asignación está completa/);
    expect([...v.predefinidos, ...v.propuestos, ...v.mixtos]).toEqual([]);
  });

  it("redacta el diagnóstico, los ayudantes y los avisos", () => {
    const v = armarVista({ ...base, avisosVigentes: 3 }, nombres);
    expect(v.resumen).toBe(
      "Faltan 1 ayudante en 1 horario (3 de 4 cupos cubiertos).",
    );
    expect(v.sinCubrir[0].titulo).toBe("Vie 17:00–18:10 (P1)");
    expect(v.sinCubrir[0].diagnostico).toMatch(/nadie lo marcó/);
    expect(v.incompletos.map((a) => `${a.nombre}: ${a.detalle}`)).toEqual([
      "Ana: No ha marcado disponibilidad (máximo 2)",
      "Beto: 1 de 2 ayudantías",
    ]);
    expect(v.avisos).toMatch(/^Hay 3 avisos del sistema vigentes/);
    expect(armarVista(base, nombres).avisos).toBeNull();
  });

  it("redacta cada plan con traslados, movimientos, cobertura y acción", () => {
    const v = armarVista(base, nombres);
    const lun = nombreFranja(nombres.horarios.get("lun"));
    const [p] = v.predefinidos;
    expect(p.titulo).toBe("Plan 1");
    expect(p.traslados).toEqual([`1 cupo de Vie 17:00–18:10 (P1) a ${lun}`]);
    expect(p.movimientos).toEqual([`Ana toma ${lun}`]);
    expect(p.cobertura).toBe("Quedarían 4 de 4 cupos cubiertos");
    expect(p.faltan).toBe(0);
    expect(p.accion).toEqual(base.predefinidos[0].traslados);

    const [q] = v.propuestos;
    expect(q.traslados).toEqual([
      "2 cupos de Vie 17:00–18:10 (P1) a un horario nuevo el Jue 14:00–15:10",
    ]);
    expect(q.movimientos).toEqual([
      `Beto pasa de ${lun} a un horario nuevo el Jue 14:00–15:10`,
    ]);
    expect(q.faltan).toBe(1);
    expect(v.mixtos).toEqual([]);
  });
});
