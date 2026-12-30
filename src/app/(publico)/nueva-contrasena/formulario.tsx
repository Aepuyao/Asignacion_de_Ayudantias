"use client";

import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { cambiarContrasena } from "@/lib/auth/acciones";
import { LARGO_MINIMO_CONTRASENA } from "@/lib/auth/validacion";

export function FormularioNuevaContrasena() {
  const [estado, accion, enviando] = useActionState(cambiarContrasena, {});

  return (
    <form action={accion} noValidate className="flex flex-col gap-5">
      {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
      <Campo
        etiqueta="Contraseña nueva"
        name="contrasena"
        type="password"
        autoComplete="new-password"
        required
        minLength={LARGO_MINIMO_CONTRASENA}
        ayuda={`Al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`}
        error={estado.errores?.contrasena}
      />
      <Campo
        etiqueta="Repite la contraseña"
        name="confirmacion"
        type="password"
        autoComplete="new-password"
        required
        error={estado.errores?.confirmacion}
      />
      <Button
        type="submit"
        disabled={enviando}
        className="mt-1 h-[46px] text-base"
      >
        {enviando ? "Guardando…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
