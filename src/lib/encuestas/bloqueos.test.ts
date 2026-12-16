import { describe, expect, it } from "vitest";
import {
  agregar,
  confirmar,
  crearEstado,
  descartar,
  sincronizar,
  visibles,
} from "./bloqueos";

const ver = (e: Parameters<typeof visibles>[0]) => [...visibles(e)].sort();

describe("bloqueos del ayudante", () => {
  it("muestra los cambios pendientes antes de que respondan", () => {
    const e = agregar(crearEstado(["a"]), {
      id: 1,
      ids: ["b"],
      bloquear: true,
    });
    expect(ver(e)).toEqual(["a", "b"]);
  });

  it("al confirmar, el cambio queda en lo confirmado", () => {
    let e = agregar(crearEstado([]), { id: 1, ids: ["a"], bloquear: true });
    e = confirmar(e, 1);
    expect(e.pendientes).toEqual([]);
    expect(ver(e)).toEqual(["a"]);
  });

  it("si falla, no desbloquea los bloques que ya estaban bloqueados", () => {
    // "a" ya estaba bloqueado en la base; el cambio fallido lo incluía.
    let e = agregar(crearEstado(["a"]), {
      id: 1,
      ids: ["a", "b"],
      bloquear: true,
    });
    e = descartar(e, 1);
    expect(ver(e)).toEqual(["a"]);
  });

  it("un guardado que falla no deshace un cambio posterior", () => {
    // Bloquear, desbloquear y volver a bloquear "a"; el primero falla y los
    // otros dos se guardan. La base queda con "a" bloqueado.
    let e = crearEstado([]);
    e = agregar(e, { id: 1, ids: ["a"], bloquear: true });
    e = agregar(e, { id: 2, ids: ["a"], bloquear: false });
    e = agregar(e, { id: 3, ids: ["a"], bloquear: true });
    expect(ver(e)).toEqual(["a"]);

    e = descartar(e, 1);
    expect(ver(e)).toEqual(["a"]);
    e = confirmar(e, 2);
    e = confirmar(e, 3);
    expect(ver(e)).toEqual(["a"]);
    expect([...e.confirmados]).toEqual(["a"]);
  });

  it("un desbloqueo que falla deja el bloque bloqueado", () => {
    let e = agregar(crearEstado(["a"]), { id: 1, ids: ["a"], bloquear: false });
    expect(ver(e)).toEqual([]);
    e = descartar(e, 1);
    expect(ver(e)).toEqual(["a"]);
  });
});

describe("sincronizar con lo que manda el servidor", () => {
  it("toma los bloqueados nuevos del servidor", () => {
    const e = sincronizar(crearEstado(["a"]), ["a", "b"]);
    expect(ver(e)).toEqual(["a", "b"]);
  });

  it("también cuando el servidor desbloqueó alguno", () => {
    const e = sincronizar(crearEstado(["a", "b"]), ["b"]);
    expect(ver(e)).toEqual(["b"]);
  });

  it("mantiene encima los cambios pendientes", () => {
    let e = agregar(crearEstado([]), { id: 1, ids: ["c"], bloquear: true });
    e = sincronizar(e, ["a"]);
    expect(ver(e)).toEqual(["a", "c"]);
  });

  it("si no cambió, devuelve el mismo estado", () => {
    const e = crearEstado(["b", "a"]);
    expect(sincronizar(e, ["a", "b"])).toBe(e);
  });
});
