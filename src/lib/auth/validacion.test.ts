import { describe, expect, it } from "vitest";
import { leerIngreso, leerRegistro, mensajeErrorAuth } from "./validacion";

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

describe("leerIngreso", () => {
  it("normaliza el correo", () => {
    const { datos, errores } = leerIngreso(
      formulario({ email: "  Ana@USM.cl ", contrasena: "secreta123" }),
    );
    expect(datos.email).toBe("ana@usm.cl");
    expect(errores).toEqual({});
  });

  it("marca correo inválido y contraseña vacía", () => {
    const { errores } = leerIngreso(formulario({ email: "ana" }));
    expect(errores.email).toBeDefined();
    expect(errores.contrasena).toBeDefined();
  });
});

describe("leerRegistro", () => {
  it("acepta datos válidos y limpia espacios del nombre", () => {
    const { datos, errores } = leerRegistro(
      formulario({
        nombre: "  Ana   Pérez ",
        email: "ana@usm.cl",
        contrasena: "12345678",
      }),
    );
    expect(datos.nombre).toBe("Ana Pérez");
    expect(errores).toEqual({});
  });

  it("exige nombre y contraseña de 8 caracteres", () => {
    const { errores } = leerRegistro(
      formulario({ nombre: " ", email: "ana@usm.cl", contrasena: "1234567" }),
    );
    expect(errores.nombre).toBeDefined();
    expect(errores.contrasena).toBeDefined();
    expect(errores.email).toBeUndefined();
  });
});

describe("mensajeErrorAuth", () => {
  it("traduce credenciales inválidas y tiene un mensaje por defecto", () => {
    expect(mensajeErrorAuth("invalid_credentials")).toMatch(/contraseña/);
    expect(mensajeErrorAuth("otro")).toMatch(/Inténtalo de nuevo/);
    expect(mensajeErrorAuth(undefined)).toMatch(/Inténtalo de nuevo/);
  });
});
