"use client";

import {
  GrillaHoraria,
  LeyendaGrilla,
  type EstadoCelda,
  type MuestraLeyenda,
} from "@/components/grilla-horaria";
import type { Bloque } from "@/lib/asignaciones/datos";
import type { BloqueDetalle } from "@/lib/postulantes/detalle";

interface Props {
  /** Todos los bloques de la planilla. */
  bloques: Bloque[];
  /** Bloques marcados o asignados del postulante. */
  detalle: BloqueDetalle[];
  /** "Asignado" después de generar; "Asignación tentativa" antes. */
  textoAsignado: string;
}

/** Disponibilidad de un postulante en la grilla, de solo lectura (B07). */
export function GrillaPostulante({ bloques, detalle, textoAsignado }: Props) {
  const porId = new Map(detalle.map((b) => [b.id, b]));
  const marcados = new Set(detalle.filter((b) => b.marcado).map((b) => b.id));

  const estado = (b: Bloque): EstadoCelda => {
    const d = porId.get(b.id);
    if (!d) return {};
    const asignado = d.asignado.length > 0;
    if (asignado && !d.marcado)
      return { tono: "aviso", texto: `${textoAsignado} sin marcarlo` };
    return {
      tono: d.conHorarios ? "normal" : "propuesto",
      texto: asignado
        ? textoAsignado
        : d.conHorarios
          ? "Disponible"
          : "Si se necesita",
      resaltada: asignado,
    };
  };

  const leyenda: { muestra: MuestraLeyenda; texto: string }[] = [
    { muestra: "marcado", texto: "Marcó (con horarios)" },
  ];
  if (detalle.some((d) => d.marcado && !d.conHorarios))
    leyenda.push({ muestra: "propuesto", texto: "Marcó (sin horario)" });
  if (detalle.some((d) => d.asignado.length > 0 && d.marcado))
    leyenda.push({ muestra: "elegido", texto: textoAsignado });
  if (detalle.some((d) => d.asignado.length > 0 && !d.marcado))
    leyenda.push({ muestra: "aviso", texto: `${textoAsignado} sin marcarlo` });
  leyenda.push({ muestra: "libre", texto: "Bloque libre" });

  return (
    <div className="flex flex-col gap-4">
      <LeyendaGrilla items={leyenda} />
      <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
        <GrillaHoraria
          titulo="Disponibilidad del postulante"
          bloques={bloques}
          seleccionados={marcados}
          estado={estado}
        />
      </div>
    </div>
  );
}
