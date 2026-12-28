"use client";

import { Pencil } from "lucide-react";
import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LARGO_MAXIMO_NOMBRE } from "@/lib/asignaciones/validacion";
import {
  renombrarPlanilla,
  type EstadoNombrePlanilla,
} from "@/lib/planillas/acciones";

/** Título de la planilla con un botón para cambiarle el nombre. */
export function NombrePlanilla({ id, nombre }: { id: string; nombre: string }) {
  const [editando, setEditando] = useState(false);
  const [estado, enviar, pendiente] = useActionState(
    async (anterior: EstadoNombrePlanilla, formulario: FormData) => {
      const r = await renombrarPlanilla(anterior, formulario);
      if (r.ok) setEditando(false);
      return r;
    },
    {},
  );
  const idCampo = useId();

  if (!editando)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[28px] leading-tight font-bold break-words sm:text-[32px]">
          {nombre}
        </h1>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setEditando(true)}
          className="text-muted-foreground h-11 px-3 text-base"
        >
          <Pencil aria-hidden />
          Cambiar nombre
        </Button>
      </div>
    );

  return (
    <form action={enviar} noValidate className="flex max-w-xl flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={idCampo} className="text-base font-medium">
        Nombre de la planilla
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={idCampo}
          name="nombre"
          required
          autoFocus
          maxLength={LARGO_MAXIMO_NOMBRE}
          defaultValue={estado.nombre ?? nombre}
          aria-invalid={estado.error ? true : undefined}
          aria-describedby={estado.error ? `${idCampo}-error` : undefined}
          className="h-11 min-w-0 flex-1 px-3 text-base md:text-base"
        />
        <Button
          type="submit"
          disabled={pendiente}
          className="h-11 px-4 text-base"
        >
          {pendiente ? "Guardando…" : "Guardar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setEditando(false)}
          className="h-11 px-4 text-base"
        >
          Cancelar
        </Button>
      </div>
      {estado.error && (
        <p id={`${idCampo}-error`} className="text-destructive text-sm">
          {estado.error}
        </p>
      )}
    </form>
  );
}
