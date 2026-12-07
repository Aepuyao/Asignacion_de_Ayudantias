import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { EditorHorarios } from "@/components/asignacion/editor-horarios";
import { listarBloques, obtenerAsignacion } from "@/lib/asignaciones/datos";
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

  if (asignacion.rol === "participante")
    return (
      <>
        <EncabezadoAsignacion asignacion={asignacion} />
        <div className="bg-card text-muted-foreground rounded-xl border p-6">
          Cuando el encargado defina los horarios podrás marcar aquí tu
          disponibilidad.
        </div>
      </>
    );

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
