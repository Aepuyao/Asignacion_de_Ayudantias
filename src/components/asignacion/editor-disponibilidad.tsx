"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import { GrillaHoraria, LeyendaGrilla } from "@/components/grilla-horaria";
import type { Bloque } from "@/lib/asignaciones/datos";
import type { ResumenBloque } from "@/lib/disponibilidad/datos";
import { marcarBloques } from "@/lib/disponibilidad/acciones";

interface Props {
  idAsignacion: string;
  bloques: Bloque[];
  marcados: string[];
  resumenPorBloque: Record<string, ResumenBloque>;
  /** Bloques en que quedó elegido (solo después de generar). */
  elegidos: string[];
}

type Guardado = "listo" | "guardando" | "error";

/**
 * Disponibilidad del participante: marca bloques en la grilla y cada cambio
 * se guarda solo. La pantalla se actualiza al instante y, si el guardado
 * falla, el cambio se deshace y se avisa.
 */
export function EditorDisponibilidad({
  idAsignacion,
  bloques,
  marcados: iniciales,
  resumenPorBloque,
  elegidos,
}: Props) {
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(
    () => new Set(iniciales),
  );
  const [guardado, setGuardado] = useState<Guardado>("listo");
  const [error, setError] = useState<string | null>(null);
  const [cambios, setCambios] = useState(0);
  // Los cambios se guardan en orden, uno tras otro.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const pendientes = useRef(0);

  const aplicar = useCallback((ids: string[], marcar: boolean) => {
    setMarcados((anterior) => {
      const nuevo = new Set(anterior);
      for (const id of ids) {
        if (marcar) nuevo.add(id);
        else nuevo.delete(id);
      }
      return nuevo;
    });
  }, []);

  const seleccionar = useCallback(
    (ids: string[], marcar: boolean) => {
      aplicar(ids, marcar);
      setError(null);
      setGuardado("guardando");
      setCambios((n) => n + 1);
      pendientes.current++;
      cola.current = cola.current.then(async () => {
        const r = await marcarBloques(idAsignacion, ids, marcar).catch(
          () =>
            ({
              ok: false,
              error: "No se pudo guardar el último cambio. Revisa tu conexión.",
            }) as const,
        );
        pendientes.current--;
        if (!r.ok) {
          aplicar(ids, !marcar);
          setError(r.error);
          setGuardado("error");
        } else if (pendientes.current === 0) {
          setGuardado((g) => (g === "error" ? g : "listo"));
        }
      });
    },
    [aplicar, idAsignacion],
  );

  const conHorarios = bloques.filter((b) => resumenPorBloque[b.id]);
  if (conHorarios.length === 0)
    return (
      <div className="bg-card text-muted-foreground rounded-xl border p-6">
        El encargado todavía no define horarios. Cuando lo haga, podrás marcar
        aquí los bloques en que puedes hacer ayudantía.
      </div>
    );

  const n = marcados.size;
  return (
    <div className="flex flex-col gap-4">
      <LeyendaGrilla
        items={[
          { muestra: "disponible", texto: "Disponible para marcar" },
          { muestra: "marcado", texto: "Marcado" },
          ...(elegidos.length > 0
            ? [{ muestra: "elegido" as const, texto: "Elegido" }]
            : []),
          { muestra: "atenuado", texto: "Sin horarios" },
          { muestra: "libre", texto: "Bloque libre" },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="font-semibold">
          {n}{" "}
          <span className="text-muted-foreground font-normal">
            {n === 1 ? "bloque marcado" : "bloques marcados"}
          </span>
        </p>
        <p
          role="status"
          className="text-muted-foreground flex items-center gap-1.5 text-sm"
        >
          {guardado === "guardando" ? (
            <>
              <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden
              />
              Guardando…
            </>
          ) : guardado === "listo" && cambios > 0 ? (
            <>
              <Check className="text-primary size-4" aria-hidden />
              Cambios guardados
            </>
          ) : null}
        </p>
      </div>
      {error && <Aviso>{error}</Aviso>}
      <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
        <GrillaHoraria
          titulo="Mi disponibilidad"
          bloques={bloques}
          seleccionados={marcados}
          onSeleccionar={seleccionar}
          estado={(b) => {
            const r = resumenPorBloque[b.id];
            if (!r) return { deshabilitada: true, texto: "Sin horarios" };
            if (elegidos.includes(b.id))
              return { texto: "Elegido", resaltada: true };
            return {
              texto: `${r.cupos} ${r.cupos === 1 ? "cupo" : "cupos"} · ${r.postulantes} ${r.postulantes === 1 ? "postulante" : "postulantes"}`,
            };
          }}
        />
      </div>
    </div>
  );
}
