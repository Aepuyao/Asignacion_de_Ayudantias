"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { registrarse } from "@/lib/auth/acciones";
import { LARGO_MINIMO_CONTRASENA } from "@/lib/auth/validacion";

export function FormularioRegistro() {
  const siguiente = useSearchParams().get("siguiente") ?? "";
  const [estado, accion, enviando] = useActionState(registrarse, {});

  if (estado.confirmarEmail) {
    return (
      <Aviso tipo="exito">
        Te enviamos un correo a <strong>{estado.confirmarEmail}</strong>. Abre
        el enlace para confirmar tu cuenta y después{" "}
        <Link href="/ingreso" className="font-medium underline">
          ingresa
        </Link>
        .
      </Aviso>
    );
  }

  return (
    <form action={accion} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="siguiente" value={siguiente} />
      {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
      <Campo
        etiqueta="Nombre"
        name="nombre"
        autoComplete="name"
        required
        maxLength={100}
        defaultValue={estado.valores?.nombre}
        error={estado.errores?.nombre}
      />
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
        autoComplete="new-password"
        required
        minLength={LARGO_MINIMO_CONTRASENA}
        ayuda={`Al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`}
        error={estado.errores?.contrasena}
      />
      <Button
        type="submit"
        disabled={enviando}
        className="mt-1 h-[46px] text-base"
      >
        {enviando ? "Creando cuenta…" : "Crear cuenta"}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        ¿Ya tienes cuenta?{" "}
        <Link
          href={
            siguiente
              ? `/ingreso?siguiente=${encodeURIComponent(siguiente)}`
              : "/ingreso"
          }
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Ingresar
        </Link>
      </p>
    </form>
  );
}
