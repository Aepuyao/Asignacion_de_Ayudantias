"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { pedirRecuperacion } from "@/lib/auth/acciones";

export function FormularioRecuperar() {
  const enlaceInvalido = useSearchParams().get("error") === "enlace";
  const [estado, accion, enviando] = useActionState(pedirRecuperacion, {});

  if (estado.recuperacionEnviada) {
    return (
      <Aviso tipo="exito">
        Si existe una cuenta con <strong>{estado.recuperacionEnviada}</strong>,
        te enviamos un correo con un enlace para crear una contraseña nueva. Si
        no llega en unos minutos, revisa la carpeta de spam.
      </Aviso>
    );
  }

  return (
    <form action={accion} noValidate className="flex flex-col gap-5">
      {enlaceInvalido && !estado.mensaje && (
        <Aviso>El enlace no es válido o ya venció. Pide uno nuevo.</Aviso>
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
      <Button
        type="submit"
        disabled={enviando}
        className="mt-1 h-[46px] text-base"
      >
        {enviando ? "Enviando…" : "Enviar enlace"}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        ¿Te acordaste?{" "}
        <Link
          href="/ingreso"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Ingresar
        </Link>
      </p>
    </form>
  );
}
