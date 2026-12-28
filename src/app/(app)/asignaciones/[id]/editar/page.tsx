import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { Confirmar } from "@/components/confirmar";
import { FormularioAsignacion } from "@/components/formulario-asignacion";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import {
  editarAsignacion,
  eliminarAsignacion,
} from "@/lib/asignaciones/acciones";
import { listarPlanillas, obtenerAsignacion } from "@/lib/asignaciones/datos";
import { INICIO } from "@/lib/rutas";

export const metadata: Metadata = { title: "Editar asignación · Ayudantías" };

export default function PaginaEditarAsignacion({
  params,
}: PageProps<"/asignaciones/[id]/editar">) {
  return (
    <Suspense>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]/editar">["params"];
}) {
  const { id } = await params;
  const [asignacion, planillas] = await Promise.all([
    obtenerAsignacion(id),
    listarPlanillas(),
  ]);
  if (!asignacion) redirect(INICIO);
  if (asignacion.rol !== "encargado") redirect(`/asignaciones/${id}`);

  // La planilla actual puede no estar entre las elegibles (por ejemplo, si
  // era de otro usuario); se agrega para poder mostrarla.
  const opciones = planillas.some((p) => p.id === asignacion.idPlanilla)
    ? planillas
    : [
        {
          id: asignacion.idPlanilla,
          nombre: asignacion.planilla,
          predefinida: false,
        },
        ...planillas,
      ];

  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis asignaciones", href: "/asignaciones" },
          { texto: asignacion.nombre, href: `/asignaciones/${asignacion.id}` },
          { texto: "Editar" },
        ]}
      />
      <h1 className="mb-8 text-[28px] leading-tight font-bold sm:text-[32px]">
        Editar asignación
      </h1>
      <FormularioAsignacion
        accion={editarAsignacion}
        planillas={opciones}
        enlacePlanillas
        id={asignacion.id}
        nombre={asignacion.nombre}
        planilla={asignacion.idPlanilla}
        planillaFija={asignacion.tieneHorarios}
        enviar="Guardar cambios"
        enviando="Guardando…"
        cancelar={`/asignaciones/${asignacion.id}`}
      />

      <section className="border-destructive/40 mt-12 max-w-xl rounded-xl border p-5">
        <h2 className="text-lg font-bold">Eliminar asignación</h2>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">
          Se borran sus horarios, los participantes, su disponibilidad y los
          resultados. No se puede deshacer.
        </p>
        <Confirmar
          disparador={
            <>
              <Trash2 aria-hidden />
              Eliminar asignación
            </>
          }
          titulo="¿Eliminar la asignación?"
          descripcion={
            <>
              Se borrará <strong>{asignacion.nombre}</strong> con todos sus
              horarios, participantes y resultados. No se puede deshacer.
            </>
          }
          confirmar="Eliminar asignación"
          confirmando="Eliminando…"
          accion={eliminarAsignacion}
          campos={{ id: asignacion.id }}
          variante="destructive"
          className="h-11 px-4 text-base"
        />
      </section>
    </>
  );
}
