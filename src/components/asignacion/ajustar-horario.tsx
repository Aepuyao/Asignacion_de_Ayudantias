"use client";

import { useState, useTransition } from "react";
import { SlidersHorizontal, TriangleAlert } from "lucide-react";
import { Aviso } from "@/components/aviso";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { agregarAyudante, quitarAyudante } from "@/lib/ajustes/acciones";

export interface AsignadoAjuste {
  idSeleccion: string;
  nombre: string;
  origen: "automatica" | "manual";
}

export interface OpcionAjuste {
  idSeleccion: string;
  nombre: string;
  /** "2 de 3" ayudantías asignadas. */
  carga: string;
  /** Advertencias ya redactadas; si `bloqueada`, no se puede agregar. */
  avisos: string[];
  bloqueada: boolean;
}

/** Diálogo para agregar o quitar ayudantes de un horario (T15). */
export function AjustarHorario({
  idHorario,
  titulo,
  detalle,
  cupos,
  asignados,
  opciones,
}: {
  idHorario: string;
  titulo: string;
  detalle: string;
  cupos: number;
  asignados: AsignadoAjuste[];
  opciones: OpcionAjuste[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const lleno = asignados.length >= cupos;

  function ejecutar(accion: typeof agregarAyudante, idSeleccion: string): void {
    setError(null);
    setEnCurso(idSeleccion);
    iniciar(async () => {
      const r = await accion(idHorario, idSeleccion);
      if (!r.ok) setError(r.error);
      setEnCurso(null);
    });
  }

  return (
    <Dialog onOpenChange={(abierto) => abierto && setError(null)}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <SlidersHorizontal aria-hidden />
        Ajustar
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {detalle} · {asignados.length} de {cupos}{" "}
            {cupos === 1 ? "cupo ocupado" : "cupos ocupados"}
          </DialogDescription>
        </DialogHeader>

        {error && <Aviso>{error}</Aviso>}

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Asignados</h3>
          {asignados.length === 0 ? (
            <p className="text-muted-foreground italic">Nadie todavía.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {asignados.map((a) => (
                <li
                  key={a.idSeleccion}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{a.nombre}</span>
                    <span className="text-muted-foreground text-xs">
                      {a.origen === "manual" ? "Manual" : "Automática"}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pendiente}
                    onClick={() => ejecutar(quitarAyudante, a.idSeleccion)}
                    aria-label={`Quitar a ${a.nombre}`}
                  >
                    {enCurso === a.idSeleccion ? "Quitando…" : "Quitar"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {asignados.length > 0 && (
            <p className="text-muted-foreground text-xs">
              Quien quites no vuelve a este horario cuando se recalcule, salvo
              que lo agregues de nuevo.
            </p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">Agregar ayudante</h3>
          {lleno && opciones.length > 0 && (
            <Aviso tipo="aviso">
              El horario ya tiene sus cupos completos. Si agregas a alguien,
              quedará con más ayudantes de los pedidos.
            </Aviso>
          )}
          {opciones.length === 0 ? (
            <p className="text-muted-foreground italic">
              No hay más participantes para agregar.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {opciones.map((o) => (
                <li
                  key={o.idSeleccion}
                  className="flex items-start justify-between gap-3 px-3 py-2"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate">
                      {o.nombre}{" "}
                      <span className="text-muted-foreground text-xs whitespace-nowrap">
                        · {o.carga}
                      </span>
                    </span>
                    {o.avisos.length > 0 && (
                      <ul className="flex flex-col gap-0.5">
                        {o.avisos.map((t) => (
                          <li
                            key={t}
                            className={
                              o.bloqueada
                                ? "text-destructive flex gap-1 text-xs"
                                : "text-foreground/80 flex gap-1 text-xs"
                            }
                          >
                            <TriangleAlert
                              aria-hidden
                              className="text-warning mt-px size-3.5 shrink-0"
                            />
                            {t}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant={o.avisos.length > 0 ? "outline" : "default"}
                    disabled={pendiente || o.bloqueada}
                    onClick={() => ejecutar(agregarAyudante, o.idSeleccion)}
                    aria-label={`Agregar a ${o.nombre}`}
                  >
                    {enCurso === o.idSeleccion ? "Agregando…" : "Agregar"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
