"use client";

import Link from "next/link";
import { useActionState } from "react";
import { cn } from "cn";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Button, buttonVariants } from "@/components/ui/button";
import type { EstadoAsignacion } from "@/lib/asignaciones/acciones";
import type { Planilla } from "@/lib/asignaciones/datos";
import { LARGO_MAXIMO_NOMBRE } from "@/lib/asignaciones/validacion";

interface Props {
  accion: (
    anterior: EstadoAsignacion,
    formulario: FormData,
  ) => Promise<EstadoAsignacion>;
  planillas: Planilla[];
  /** Id de la asignación al editar. */
  id?: string;
  nombre?: string;
  planilla?: string;
  /** La planilla no se puede cambiar (la asignación ya tiene horarios). */
  planillaFija?: boolean;
  /** Ejemplo en el campo de nombre. */
  ejemploNombre?: string;
  /** Explicación bajo "Planilla de bloques" cuando se puede elegir. */
  ayudaPlanilla?: string;
  /** Explicación cuando la planilla está fija. */
  ayudaPlanillaFija?: string;
  /** Título de la lista de planillas. */
  etiquetaPlanilla?: string;
  /** Muestra un enlace a Mis planillas para crear una propia (B05). */
  enlacePlanillas?: boolean;
  enviar: string;
  enviando: string;
  cancelar: string;
}

/** Formulario para crear o editar una asignación o una encuesta. */
export function FormularioAsignacion({
  accion,
  planillas,
  id,
  nombre,
  planilla,
  planillaFija = false,
  ejemploNombre = "Por ejemplo: Ayudantías Cálculo I",
  ayudaPlanilla = "Los bloques horarios en que se pueden definir las ayudantías.",
  ayudaPlanillaFija = "La asignación ya tiene horarios, así que la planilla no se puede cambiar.",
  etiquetaPlanilla = "Planilla de bloques",
  enlacePlanillas = false,
  enviar,
  enviando,
  cancelar,
}: Props) {
  const [estado, enviarFormulario, pendiente] = useActionState(accion, {});
  const elegida =
    estado.valores?.planilla ?? planilla ?? planillas[0]?.id ?? "";

  return (
    <form
      action={enviarFormulario}
      noValidate
      className="flex max-w-xl flex-col gap-6"
    >
      {id && <input type="hidden" name="id" value={id} />}
      {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
      <Campo
        etiqueta="Nombre"
        name="nombre"
        required
        maxLength={LARGO_MAXIMO_NOMBRE}
        placeholder={ejemploNombre}
        defaultValue={estado.valores?.nombre ?? nombre}
        error={estado.errores?.nombre}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-medium">
          {etiquetaPlanilla}
        </legend>
        <p className="text-muted-foreground -mt-1 text-sm">
          {planillaFija ? ayudaPlanillaFija : ayudaPlanilla}
        </p>
        {/* key: al volver con error, la opción marcada sigue lo enviado. */}
        <div key={elegida} className="flex flex-col gap-2">
          {planillas.map((p) => (
            <label
              key={p.id}
              className={cn(
                "bg-card has-checked:border-primary has-checked:ring-primary/30 has-focus-visible:outline-ring flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 has-checked:ring-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-2",
                planillaFija && "cursor-not-allowed opacity-70",
              )}
            >
              <input
                type="radio"
                name="planilla"
                value={p.id}
                defaultChecked={p.id === elegida}
                disabled={planillaFija && p.id !== elegida}
                className="accent-primary size-4"
              />
              <span className="font-medium">{p.nombre}</span>
              {p.predefinida && (
                <span className="text-muted-foreground text-sm">
                  predefinida
                </span>
              )}
            </label>
          ))}
        </div>
        {estado.errores?.planilla && (
          <p className="text-destructive text-sm">{estado.errores.planilla}</p>
        )}
        {enlacePlanillas && !planillaFija && (
          <p className="text-muted-foreground text-sm">
            ¿Tu horario no calza?{" "}
            <Link
              href="/planillas/nueva"
              className="text-primary font-medium underline underline-offset-4"
            >
              Copia una planilla y ajusta sus bloques
            </Link>
            .
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          disabled={pendiente}
          className="h-[46px] px-5 text-base"
        >
          {pendiente ? enviando : enviar}
        </Button>
        <Link
          href={cancelar}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-[46px] px-5 text-base",
          )}
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
