"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import { cambiarMaximo } from "@/lib/disponibilidad/acciones";
import { MAXIMO_AYUDANTIAS } from "@/lib/disponibilidad/limites";

/** Máximo de ayudantías de un participante; se guarda al cambiarlo. */
export function SelectorMaximo({
  idSeleccion,
  valor,
  nombre,
}: {
  idSeleccion: string;
  valor: number;
  nombre: string;
}) {
  const id = useId();
  const [optimista, setOptimista] = useOptimistic(valor);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const opciones = Array.from(
    { length: Math.max(MAXIMO_AYUDANTIAS, valor) },
    (_, i) => i + 1,
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-muted-foreground text-sm">
          Máximo
          <span className="sr-only"> de ayudantías de {nombre}</span>
        </label>
        <select
          id={id}
          value={optimista}
          disabled={pendiente}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            const n = Number(e.target.value);
            setError(null);
            iniciar(async () => {
              setOptimista(n);
              const r = await cambiarMaximo(idSeleccion, n);
              if (!r.ok) setError(r.error);
            });
          }}
          className="bg-card focus-visible:outline-ring h-11 rounded-lg border px-2 text-base tabular-nums focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {opciones.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
