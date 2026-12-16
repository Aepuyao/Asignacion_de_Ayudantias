"use client";

import { Lock, LockOpen } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { cambiarEstadoEncuesta } from "@/lib/encuestas/acciones";

/** Cierra o vuelve a abrir una encuesta. */
export function BotonEstado({ id, abierta }: { id: string; abierta: boolean }) {
  return (
    <form action={cambiarEstadoEncuesta}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="abierta" value={String(!abierta)} />
      <Enviar abierta={abierta} />
    </form>
  );
}

function Enviar({ abierta }: { abierta: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="outline"
      disabled={pending}
      className="h-11 px-4 text-base"
    >
      {abierta ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
      {pending
        ? abierta
          ? "Cerrando…"
          : "Abriendo…"
        : abierta
          ? "Cerrar encuesta"
          : "Abrir encuesta"}
    </Button>
  );
}
