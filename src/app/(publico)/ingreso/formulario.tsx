"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { iniciarSesion } from "@/lib/auth/acciones";

export function FormularioIngreso() {
  const parametros = useSearchParams();
  const siguiente = parametros.get("siguiente") ?? "";
  const [estado, accion, enviando] = useActionState(iniciarSesion, {});
  const errorConfirmacion =
    parametros.get("error") === "confirmacion" && !estado.mensaje;
  const cuentaCerrada = parametros.get("error") === "cuenta" && !estado.mensaje;

  return (
    <form action={accion} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="siguiente" value={siguiente} />
      {errorConfirmacion && (
        <Aviso>
          El enlace de confirmación no es válido o ya venció. Intenta ingresar o
          regístrate de nuevo.
        </Aviso>
      )}
      {cuentaCerrada && (
        <Aviso tipo="aviso">
          Tu sesión se cerró porque la cuenta ya no existe. Ingresa con otra
          cuenta o regístrate de nuevo.
        </Aviso>
      )}
      {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
      <Campo
        etiqueta="Correo"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={estado.valores?.email}
        error={estado.errores?.email}
      />
      <Campo
        etiqueta="Contraseña"
        name="contrasena"
        type="password"
        autoComplete="current-password"
        required
        error={estado.errores?.contrasena}
      />
      <Link
        href="/recuperar"
        className="text-primary -mt-2 self-end text-sm font-medium underline-offset-4 hover:underline"
      >
        ¿Olvidaste tu contraseña?
      </Link>
      <Button
        type="submit"
        disabled={enviando}
        className="mt-1 h-[46px] text-base"
      >
        {enviando ? "Ingresando…" : "Ingresar"}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        ¿No tienes cuenta?{" "}
        <Link
          href={
            siguiente
              ? `/registro?siguiente=${encodeURIComponent(siguiente)}`
              : "/registro"
          }
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Crear cuenta
        </Link>
      </p>
    </form>
  );
}
