"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Botón que copia un texto al portapapeles y avisa que se copió. */
export function Copiar({
  texto,
  etiqueta,
}: {
  texto: string;
  etiqueta: string;
}) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 px-3 text-base"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
        } catch {
          // Sin permiso para el portapapeles: el texto sigue visible para
          // copiarlo a mano.
        }
      }}
    >
      {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span aria-live="polite">{copiado ? "Copiado" : etiqueta}</span>
    </Button>
  );
}
