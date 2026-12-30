import { describe, expect, it } from "vitest";
import {
  leerIngreso,
  leerNuevaContrasena,
  leerRecuperacion,
  leerRegistro,
  mensajeErrorAuth,
} from "./validacion";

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

describe("leerRecuperacion", () => {
  it("normaliza el correo", () => {
    expect(leerRecuperacion(formulario({ email: " Ana@USM.cl " }))).toEqual({
      email: "ana@usm.cl",
    });
  });

  it("rechaza un correo inválido o vacío", () => {
    expect(leerRecuperacion(formulario({ email: "ana" })).error).toBeDefined();
    expect(leerRecuperacion(formulario({})).error).toBeDefined();
  });
});

describe("leerNuevaContrasena", () => {
  it("acepta dos contraseñas iguales de 8 caracteres o más", () => {
    const { errores } = leerNuevaContrasena(
      formulario({ contrasena: "nueva1234", confirmacion: "nueva1234" }),
    );
    expect(errores).toEqual({});
  });

  it("exige el largo mínimo", () => {
    const { errores } = leerNuevaContrasena(
      formulario({ contrasena: "1234567", confirmacion: "1234567" }),
    );
    expect(errores.contrasena).toBeDefined();
    expect(errores.confirmacion).toBeUndefined();
  });

  it("exige que la confirmación coincida", () => {
    const { errores } = leerNuevaContrasena(
      formulario({ contrasena: "nueva1234", confirmacion: "nueva12345" }),
    );
    expect(errores.contrasena).toBeUndefined();
    expect(errores.confirmacion).toBeDefined();
  });
});

describe("mensajeErrorAuth", () => {
  it("traduce credenciales inválidas y tiene un mensaje por defecto", () => {
    expect(mensajeErrorAuth("invalid_credentials")).toMatch(/contraseña/);
    expect(mensajeErrorAuth("otro")).toMatch(/Inténtalo de nuevo/);
    expect(mensajeErrorAuth(undefined)).toMatch(/Inténtalo de nuevo/);
    expect(mensajeErrorAuth("same_password")).toMatch(/distinta/);
    expect(mensajeErrorAuth("session_not_found")).toMatch(/enlace nuevo/);
  });
});
