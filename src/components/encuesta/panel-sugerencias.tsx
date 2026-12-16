"use client";

import { Sparkles } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";
import type { Bloque } from "@/lib/asignaciones/datos";
import {
  MAXIMO_SUGERENCIAS,
  textoCobertura,
  type Sugerencia,
} from "@/lib/encuestas/sugerencias";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";

interface Props {
  sugerencias: Sugerencia[];
  bloques: Bloque[];
  paralelos: 1 | 2;
  cantidad: number;
  /** Respuestas en total. */
  total: number;
  /** Índice de la sugerencia destacada en la grilla, o null. */
  elegida: number | null;
  alCambiarParalelos: (p: 1 | 2) => void;
  alCambiarCantidad: (n: number) => void;
  alElegir: (indice: number | null) => void;
}

/**
 * Sugerencias de horarios para el ayudante (B04). Se calculan en el
 * navegador con los datos del mapa, así que se actualizan solas cuando
 * cambian las respuestas o los bloqueos.
 */
export function PanelSugerencias({
  sugerencias,
  bloques,
  paralelos,
  cantidad,
  total,
  elegida,
  alCambiarParalelos,
  alCambiarCantidad,
  alElegir,
}: Props) {
  const idCantidad = useId();
  const porId = new Map(bloques.map((b) => [b.id, b]));
  const nombreBloque = (id: string) => {
    const b = porId.get(id);
    return b
      ? `${NOMBRE_DIA[b.dia]} ${rangoHoras(b.horaInicio, b.horaTermino)}`
      : "";
  };

  return (
    <section
      aria-labelledby="sugerencias-titulo"
      className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
    >
      <div>
        <h3
          id="sugerencias-titulo"
          className="font-heading flex items-center gap-2 text-lg font-semibold"
        >
          <Sparkles className="size-5" aria-hidden />
          Sugerencias de horario
        </h3>
        <p className="text-muted-foreground mt-1 text-sm">
          Los bloques con más alumnos disponibles, sin los bloqueados. Elige una
          sugerencia para verla en el mapa.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div
          role="group"
          aria-label="Paralelos"
          className="bg-muted flex rounded-lg p-1"
        >
          {([1, 2] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={paralelos === p}
              onClick={() => alCambiarParalelos(p)}
              className={cn(
                "focus-visible:outline-ring h-10 rounded-md px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2",
                paralelos === p
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p === 1 ? "1 paralelo" : "2 paralelos"}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={idCantidad} className="text-sm font-medium">
            Sugerencias
          </label>
          <select
            id={idCantidad}
            value={cantidad}
            onChange={(e) => alCambiarCantidad(Number(e.target.value))}
            className="bg-card focus-visible:outline-ring h-10 rounded-md border px-2 text-base focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            {Array.from({ length: MAXIMO_SUGERENCIAS }, (_, i) => i + 1).map(
              (n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ),
            )}
          </select>
        </div>
      </div>

      {total === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aún no responde nadie: las sugerencias aparecen con las primeras
          respuestas.
        </p>
      ) : sugerencias.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {paralelos === 2
            ? "No hay dos bloques distintos, sin bloquear y que no se topen, en que pueda algún alumno."
            : "Ningún bloque sin bloquear tiene alumnos disponibles."}
        </p>
      ) : (
        <>
          {sugerencias.length < cantidad && (
            <p className="text-muted-foreground text-sm">
              {sugerencias.length === 1
                ? "Solo hay 1 opción con alumnos disponibles."
                : `Solo hay ${sugerencias.length} opciones con alumnos disponibles.`}
            </p>
          )}
          <ol className="flex flex-col gap-2">
            {sugerencias.map((s, i) => {
              const activa = elegida === i;
              return (
                <li
                  key={s.bloques.join("+")}
                  className={cn(
                    "rounded-lg border",
                    activa && "border-primary ring-primary/30 ring-2",
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={activa}
                    onClick={() => alElegir(activa ? null : i)}
                    className="focus-visible:outline-ring hover:bg-muted/60 flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left focus-visible:outline-3 focus-visible:outline-offset-2"
                  >
                    <span className="text-muted-foreground w-5 tabular-nums">
                      {i + 1}.
                    </span>
                    <span className="min-w-0 flex-1 font-semibold">
                      {s.bloques.map(nombreBloque).join(" y ")}
                    </span>
                    <span className="text-sm tabular-nums">
                      {textoCobertura(s.cubiertos, s.total)}
                    </span>
                  </button>
                  {s.noPueden.length > 0 && (
                    <details className="px-3 pb-2 pl-11 text-sm">
                      <summary className="text-muted-foreground hover:text-foreground cursor-pointer">
                        {s.noPueden.length === 1
                          ? "1 no puede ir"
                          : `${s.noPueden.length} no pueden ir`}
                      </summary>
                      <p className="mt-1 break-words">
                        {s.noPueden.map((p) => p.nombre).join(", ")}
                      </p>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
