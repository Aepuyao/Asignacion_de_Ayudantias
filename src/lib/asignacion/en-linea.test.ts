import { describe, expect, it } from "vitest";
import {
  alcanzaUmbralAvisos,
  calcularEnLinea,
  leerEntradaEnLinea,
  type EntradaEnLinea,
} from "./en-linea";

const json = {
  version: "7",
  mi_seleccion: "ana",
  mis_excluidos: [],
  horarios: [
    {
      id: "lun",
      id_bloque: "LUN",
      dia: 1,
      hora_inicio: "08:15:00",
      hora_termino: "09:25:00",
      cupos: 1,
    },
    {
      id: "mar",
      id_bloque: "MAR",
      dia: 2,
      hora_inicio: "08:15:00",
      hora_termino: "09:25:00",
      cupos: 1,
    },
    {
      id: "mie",
      id_bloque: "MIE",
      dia: 3,
      hora_inicio: "08:15:00",
      hora_termino: "09:25:00",
      cupos: 2,
    },
  ],
  selecciones: [
    { id: "ana", maximo: 2, horarios: ["lun"] },
    { id: "beto", maximo: 1, horarios: ["lun"] },
  ],
  fijas: [],
  previas: [{ s: "beto", h: "lun" }],
};

describe("leerEntradaEnLinea", () => {
  it("convierte el resultado de entrada_en_linea", () => {
    const e = leerEntradaEnLinea(json);
    expect(e.version).toBe(7);
    expect(e.miSeleccion).toBe("ana");
    expect(e.horarios[0]).toEqual({
      id: "lun",
      idBloque: "LUN",
      dia: 1,
      horaInicio: "08:15:00",
      horaTermino: "09:25:00",
      cantAyudantes: 1,
    });
    expect(e.selecciones[0]).toEqual({
      id: "ana",
      cantAyudantias: 2,
      horarios: ["lun"],
    });
    expect(e.previas).toEqual([{ idSeleccion: "beto", idHorario: "lun" }]);
  });

  it("lee quiénes se registraron y de qué horarios los sacaron", () => {
    const e = leerEntradaEnLinea({
      ...json,
      selecciones: [
        { id: "ana", maximo: 2, horarios: [], registrada: true },
        { id: "beto", maximo: 1, horarios: [], excluidos: ["mar"] },
      ],
    });
    expect(e.registradas).toEqual(["ana"]);
    expect(e.excluidos).toEqual(new Map([["beto", ["mar"]]]));
    // Sin los campos nuevos, nadie está registrado.
    expect(leerEntradaEnLinea(json).registradas).toEqual([]);
  });

  it("rechaza datos sin horarios ni selecciones", () => {
    expect(() => leerEntradaEnLinea(null)).toThrow();
    expect(() => leerEntradaEnLinea({ version: 1 })).toThrow();
  });
});

describe("calcularEnLinea", () => {
  it("gana quien llegó primero y sugiere bloques con espacio", () => {
    const { asignaciones, estado } = calcularEnLinea(leerEntradaEnLinea(json));
    // Beto ya tenía lun: Ana no se lo quita.
    expect(asignaciones).toEqual([{ idSeleccion: "beto", idHorario: "lun" }]);
    expect(estado).toEqual({
      asignables: 0,
      maximo: 2,
      bloquesQueAyudan: ["MAR", "MIE"],
      bloquesConFalta: ["MAR", "MIE"],
    });
  });

  it("cuenta las fijas y no sugiere nada con el máximo cubierto", () => {
    const e = leerEntradaEnLinea({
      ...json,
      selecciones: [
        { id: "ana", maximo: 2, horarios: ["mie"] },
        { id: "beto", maximo: 1, horarios: ["lun"] },
      ],
      fijas: [{ s: "ana", h: "mar" }],
    });
    const { estado } = calcularEnLinea(e);
    expect(estado?.asignables).toBe(2);
    expect(estado?.bloquesQueAyudan).toEqual([]);
    expect(estado?.bloquesConFalta).toEqual(["MIE"]);
  });

  it("no sugiere horarios de los que el encargado sacó a la persona", () => {
    const e = leerEntradaEnLinea({ ...json, mis_excluidos: ["mar"] });
    expect(calcularEnLinea(e).estado?.bloquesQueAyudan).toEqual(["MIE"]);
  });

  it("sin selección propia (encargado) no hay estado", () => {
    const e = leerEntradaEnLinea({ ...json, mi_seleccion: null });
    const r = calcularEnLinea(e);
    expect(r.estado).toBeNull();
    expect(r.asignaciones).toHaveLength(1);
  });

  it("avisa desde que los registrados cubren el 70% de los cupos", () => {
    // 10 cupos: lun 1, mar 1, mie 8. Con 7 ayudantías registradas se avisa;
    // con 6, no.
    const horarios = leerEntradaEnLinea(json).horarios.map((h) =>
      h.id === "mie" ? { ...h, cantAyudantes: 8 } : h,
    );
    const selecciones = [
      { id: "ana", cantAyudantias: 2, horarios: ["lun"] },
      { id: "beto", cantAyudantias: 1, horarios: ["lun"] },
      { id: "caro", cantAyudantias: 3, horarios: [] },
      { id: "dani", cantAyudantias: 1, horarios: [] },
    ];
    const base: EntradaEnLinea = {
      ...leerEntradaEnLinea(json),
      horarios,
      selecciones,
    };
    const bajo = { ...base, registradas: ["ana", "beto", "caro"] };
    const sobre = { ...base, registradas: ["ana", "beto", "caro", "dani"] };
    expect(alcanzaUmbralAvisos(bajo)).toBe(false);
    expect(alcanzaUmbralAvisos(sobre)).toBe(true);
    expect(calcularEnLinea(bajo).avisos).toEqual([]);
    // Beto está en lun. Ana, caro y dani pueden ir a mar o mie; beto también,
    // dejándole lun a ana.
    expect(calcularEnLinea(sobre).avisos).toEqual(
      ["ana", "beto", "caro", "dani"].map((idSeleccion) => ({
        idSeleccion,
        bloques: ["MAR", "MIE"],
      })),
    );
    // Sin cupos no se avisa.
    expect(alcanzaUmbralAvisos({ ...sobre, horarios: [] })).toBe(false);
  });

  it("no calcula avisos si no se piden o si no falta nada", () => {
    const e = { ...leerEntradaEnLinea(json), registradas: ["ana", "beto"] };
    expect(calcularEnLinea(e).avisos.length).toBeGreaterThan(0);
    expect(calcularEnLinea(e, false).avisos).toEqual([]);
    const completa = {
      ...e,
      horarios: e.horarios.filter((h) => h.id === "lun"),
    };
    expect(calcularEnLinea(completa).avisos).toEqual([]);
  });

  it("no pide bloques de horarios de los que el encargado sacó a la persona", () => {
    const e = {
      ...leerEntradaEnLinea(json),
      registradas: ["ana", "beto"],
      excluidos: new Map([["ana", ["mar"]]]),
    };
    expect(
      calcularEnLinea(e).avisos.find((a) => a.idSeleccion === "ana")?.bloques,
    ).toEqual(["MIE"]);
  });

  it("calcula con 1000 postulantes en menos de 1 segundo", () => {
    // Postulantes que llegan de a uno: cada uno parte de la asignación
    // anterior, como en la aplicación. Se mide el último cálculo completo.
    let semilla = 42;
    const azar = () => {
      // En 32 bits, para no perder precisión al multiplicar.
      semilla = (Math.imul(semilla, 1103515245) + 12345) & 0x7fffffff;
      return semilla / 2 ** 31;
    };
    const horarios: EntradaEnLinea["horarios"] = [];
    for (let dia = 1; dia <= 5; dia++)
      for (let b = 0; b < 8; b++)
        for (let p = 0; p < 4; p++)
          horarios.push({
            id: `h${dia}-${b}-${p}`,
            idBloque: `${dia}-${b}`,
            dia,
            horaInicio: `${String(8 + b).padStart(2, "0")}:00`,
            horaTermino: `${String(8 + b).padStart(2, "0")}:50`,
            cantAyudantes: 1 + Math.floor(azar() * 2),
          });
    const selecciones = Array.from({ length: 1000 }, (_, i) => ({
      id: `s${i}`,
      cantAyudantias: 1 + Math.floor(azar() * 2),
      horarios: horarios.filter(() => azar() < 0.05).map((h) => h.id),
    }));
    const base: EntradaEnLinea = {
      version: 0,
      miSeleccion: "s999",
      misExcluidos: [],
      horarios,
      selecciones: selecciones.slice(0, 999),
      fijas: [],
      previas: [],
      // Todos registrados: el cálculo incluye los avisos.
      registradas: selecciones.map((s) => s.id),
      excluidos: new Map(),
    };
    const { asignaciones: previas } = calcularEnLinea(base);
    const inicio = performance.now();
    const { estado } = calcularEnLinea({ ...base, selecciones, previas });
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(estado?.maximo).toBe(selecciones[999].cantAyudantias);
  });
});
