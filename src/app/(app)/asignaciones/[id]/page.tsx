import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { EditorDisponibilidad } from "@/components/asignacion/editor-disponibilidad";
import { EditorHorarios } from "@/components/asignacion/editor-horarios";
import { Aviso } from "@/components/aviso";
import { listarBloques, obtenerAsignacion } from "@/lib/asignaciones/datos";
import { obtenerMiDisponibilidad } from "@/lib/disponibilidad/datos";
import { listarHorarios } from "@/lib/horarios/datos";

export const metadata: Metadata = { title: "Asignación · Ayudantías" };

export default function PaginaAsignacion({
  params,
}: PageProps<"/asignaciones/[id]">) {
  return (
    <Suspense fallback={<CargandoAsignacion />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]">["params"];
}) {
  const { id } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) notFound();

  if (asignacion.rol === "participante") {
    const [bloques, disponibilidad] = await Promise.all([
      listarBloques(asignacion.idPlanilla),
      obtenerMiDisponibilidad(asignacion.id),
    ]);
    const max = disponibilidad.cantAyudantias;
    return (
      <>
        <EncabezadoAsignacion
          asignacion={asignacion}
          descripcion={
            <>
              Marca los bloques en que puedes hacer ayudantía; cada cambio se
              guarda al instante. Puedes recibir hasta{" "}
              {max === 1 ? "1 ayudantía" : `${max} ayudantías`}. Encargado:{" "}
              {asignacion.encargado.nombre || asignacion.encargado.email}.
            </>
          }
        />
        {disponibilidad.generada && (
          <Aviso tipo="aviso" className="mb-6">
            <strong>El encargado ya generó la asignación.</strong> Puedes seguir
            cambiando tus bloques: el encargado verá que cambiaste tu
            disponibilidad y decidirá si vuelve a generarla.
          </Aviso>
        )}
        <EditorDisponibilidad
          idAsignacion={asignacion.id}
          bloques={bloques}
          marcados={disponibilidad.marcados}
          horariosPorBloque={disponibilidad.horariosPorBloque}
        />
      </>
    );
  }

  const [bloques, { horarios, postulantesPorBloque }] = await Promise.all([
    listarBloques(asignacion.idPlanilla),
    listarHorarios(asignacion.id),
  ]);

  return (
    <>
      <EncabezadoAsignacion
        asignacion={asignacion}
        pestana="horarios"
        descripcion={
          <>
            Planilla {asignacion.planilla} · Código para unirse:{" "}
            <span className="text-foreground font-mono font-semibold tracking-wider">
              {asignacion.codigo}
            </span>
          </>
        }
      />
      <EditorHorarios
        idAsignacion={asignacion.id}
        bloques={bloques}
        horarios={horarios}
        postulantesPorBloque={postulantesPorBloque}
      />
    </>
  );
}
