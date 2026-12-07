"use client";

import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { Button } from "@/components/ui/button";
import { unirse } from "@/lib/asignaciones/acciones";

export function BotonUnirse({ codigo }: { codigo: string }) {
  const [estado, accion, pendiente] = useActionState(unirse, {});
  return (
    <form action={accion} className="flex flex-col gap-4">
      <input type="hidden" name="codigo" value={codigo} />
      {estado.error && <Aviso>{estado.error}</Aviso>}
      <Button type="submit" disabled={pendiente} className="h-[46px] text-base">
        {pendiente ? "Uniendo…" : "Unirme a la asignación"}
      </Button>
    </form>
  );
}
