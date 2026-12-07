"use client";

import { useCallback, useState } from "react";
import { GrillaHoraria, LeyendaGrilla } from "@/components/grilla-horaria";
import type { Bloque } from "@/lib/asignaciones/datos";

export function DemoGrilla({ bloques }: { bloques: Bloque[] }) {
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [activado, setActivado] = useState<Bloque | null>(null);

  // Algunos bloques sin horarios, para ver el estado deshabilitado.
  const sinHorarios = new Set(
    bloques.filter((b) => b.etiqueta === "15-16").map((b) => b.id),
  );
  // Estados de ejemplo para la vista del encargado.
  const estadoEncargado = (b: Bloque) =>
    b.etiqueta === "9-10"
      ? { tono: "exito" as const, texto: "2 horarios" }
      : b.etiqueta === "11-12" && b.dia === 3
        ? { tono: "aviso" as const, texto: "Faltan postulantes" }
        : {};

  const seleccionar = useCallback((ids: string[], marcar: boolean) => {
    setMarcados((anterior) => {
      const nuevo = new Set(anterior);
      for (const id of ids) {
        if (marcar) nuevo.add(id);
        else nuevo.delete(id);
      }
      return nuevo;
    });
  }, []);

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">Selección (disponibilidad)</h2>
        <LeyendaGrilla
          items={[
            { muestra: "disponible", texto: "Disponible para marcar" },
            { muestra: "marcado", texto: "Marcado" },
            { muestra: "atenuado", texto: "Sin horarios" },
            { muestra: "libre", texto: "Bloque libre" },
          ]}
        />
        <p role="status" className="font-semibold">
          {marcados.size}{" "}
          <span className="text-muted-foreground font-normal">
            {marcados.size === 1 ? "bloque marcado" : "bloques marcados"}
          </span>
        </p>
        <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
          <GrillaHoraria
            titulo="Disponibilidad"
            bloques={bloques}
            seleccionados={marcados}
            onSeleccionar={seleccionar}
            estado={(b) =>
              sinHorarios.has(b.id)
                ? { deshabilitada: true, texto: "Sin horarios" }
                : {}
            }
          />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">
          Activación (horarios del encargado)
        </h2>
        <LeyendaGrilla
          items={[
            { muestra: "exito", texto: "Postulantes suficientes" },
            { muestra: "aviso", texto: "Faltan postulantes" },
            { muestra: "libre", texto: "Bloque libre" },
          ]}
        />
        <p role="status" className="text-muted-foreground">
          {activado
            ? `Clic en el bloque ${activado.etiqueta} del día ${activado.dia}.`
            : "Haz clic en un bloque."}
        </p>
        <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
          <GrillaHoraria
            titulo="Horarios"
            bloques={bloques}
            onActivar={setActivado}
            estado={estadoEncargado}
          />
        </div>
      </section>
    </div>
  );
}
