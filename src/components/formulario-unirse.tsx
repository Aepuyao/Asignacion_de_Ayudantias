"use client";

import { useActionState, useId } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { unirse } from "@/lib/asignaciones/acciones";

/** Campo de código y botón para unirse a una asignación. */
export function FormularioUnirse() {
  const [estado, accion, pendiente] = useActionState(unirse, {});
  const id = useId();

  return (
    <form action={accion} noValidate className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        Código
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          name="codigo"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          placeholder="7F3A9C21"
          defaultValue={estado.codigo}
          aria-invalid={estado.error ? true : undefined}
          aria-describedby={estado.error ? `${id}-error` : undefined}
          className="h-12 px-3 font-mono text-[17px] tracking-wider uppercase md:text-[17px]"
        />
        <Button
          type="submit"
          disabled={pendiente}
          className="h-12 px-4 text-base"
        >
          {pendiente ? "Uniendo…" : "Unirme"}
        </Button>
      </div>
      {estado.error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {estado.error}
        </p>
      )}
    </form>
  );
}
