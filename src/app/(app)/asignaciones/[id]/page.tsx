import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { EditorDisponibilidad } from "@/components/asignacion/editor-disponibilidad";
import { EditorHorarios } from "@/components/asignacion/editor-horarios";
import { IndicadorCobertura } from "@/components/asignacion/indicador-cobertura";
import { Aviso } from "@/components/aviso";
import { listarBloques, obtenerAsignacion } from "@/lib/asignaciones/datos";
import { obtenerMiDisponibilidad } from "@/lib/disponibilidad/datos";
import { fechaHora } from "@/lib/fechas";
import { obtenerEstadoGeneracion } from "@/lib/generacion/datos";
import { listarHorarios } from "@/lib/horarios/datos";
import { INICIO } from "@/lib/rutas";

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
  if (!asignacion) redirect(INICIO);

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
          pestana="disponibilidad"
          descripcion={
            <>
              Marca los bloques en que puedes hacer ayudantía; cada cambio se
              guarda al instante. Puedes recibir hasta{" "}
              {max === 1 ? "1 ayudantía" : `${max} ayudantías`}. Encargado:{" "}
              {asignacion.encargado.nombre || asignacion.encargado.email}.
              {disponibilidad.plazo && (
                <>
                  {" "}
                  <strong className="text-foreground">
                    Plazo para marcar: {fechaHora(disponibilidad.plazo)}.
                  </strong>
                </>
              )}
            </>
          }
        />
        {disponibilidad.generada && (
          <Aviso tipo="aviso" className="mb-6">
            <strong>El encargado ya guardó la asignación.</strong> Puedes seguir
            cambiando tus bloques: el encargado verá que cambiaste tu
            disponibilidad.{" "}
            <Link
              href={`/asignaciones/${asignacion.id}/resultados`}
              className="text-primary font-semibold underline-offset-4 hover:underline"
            >
              Ver tus ayudantías
            </Link>
          </Aviso>
        )}
        <EditorDisponibilidad
          idAsignacion={asignacion.id}
          bloques={bloques}
          marcados={disponibilidad.marcados}
          resumenPorBloque={disponibilidad.resumenPorBloque}
          elegidos={disponibilidad.elegidos}
          estado={disponibilidad.estado}
          avisos={disponibilidad.avisos.map((a) => ({
            id: a.id,
            bloques: a.bloques,
            fecha: fechaHora(a.creadoEn),
            leido: a.leido,
            origen: a.origen,
          }))}
        />
      </>
    );
  }

  const [bloques, { horarios, postulantesPorBloque }, generacion] =
    await Promise.all([
      listarBloques(asignacion.idPlanilla),
      listarHorarios(asignacion.id),
      obtenerEstadoGeneracion(asignacion.id),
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
      <section
        aria-label="Cobertura de la asignación"
        className="bg-card mb-6 flex flex-col gap-3 rounded-xl border p-5"
      >
        <IndicadorCobertura
          idAsignacion={asignacion.id}
          cuposCubiertos={generacion.cuposCubiertos}
          cuposTotales={generacion.cuposTotales}
          guardada={generacion.generadaEn !== null}
          pagina="horarios"
        />
        {generacion.cuposTotales > 0 && (
          <p className="text-muted-foreground border-t pt-3 text-sm">
            {generacion.generadaEn
              ? `Guardada el ${fechaHora(generacion.generadaEn)}: los participantes ven sus horarios.`
              : "Sin guardar: los participantes todavía no ven sus horarios."}
          </p>
        )}
      </section>
      <EditorHorarios
        idAsignacion={asignacion.id}
        bloques={bloques}
        horarios={horarios}
        postulantesPorBloque={postulantesPorBloque}
      />
    </>
  );
}
