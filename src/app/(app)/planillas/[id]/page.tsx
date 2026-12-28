import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { Confirmar } from "@/components/confirmar";
import { EditorPlanilla } from "@/components/planilla/editor-planilla";
import { NombrePlanilla } from "@/components/planilla/nombre-planilla";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { listarBloques } from "@/lib/asignaciones/datos";
import { eliminarPlanilla } from "@/lib/planillas/acciones";
import {
  obtenerMiPlanilla,
  usoBloques,
  type ResumenPlanilla,
} from "@/lib/planillas/datos";

export const metadata: Metadata = { title: "Planilla · Ayudantías" };

export default function PaginaPlanilla({
  params,
}: PageProps<"/planillas/[id]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/planillas/[id]">["params"];
}) {
  const { id } = await params;
  const planilla = await obtenerMiPlanilla(id);
  // Solo se editan las planillas propias: cualquier otra vuelve a la lista.
  if (!planilla) redirect("/planillas");
  const [bloques, uso] = await Promise.all([
    listarBloques(planilla.id),
    usoBloques(planilla.id),
  ]);

  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis planillas", href: "/planillas" },
          { texto: planilla.nombre },
        ]}
      />
      <div className="mb-8 flex flex-col gap-2">
        <NombrePlanilla id={planilla.id} nombre={planilla.nombre} />
        <p className="text-muted-foreground">
          Haz clic en un bloque para cambiar su día, sus horas o su etiqueta.
          Los cambios se ven en todas las asignaciones y encuestas que usan la
          planilla.
        </p>
      </div>

      <EditorPlanilla idPlanilla={planilla.id} bloques={bloques} uso={uso} />

      <EliminarPlanilla planilla={planilla} />
    </>
  );
}

function EliminarPlanilla({ planilla }: { planilla: ResumenPlanilla }) {
  const enUso = planilla.asignaciones + planilla.encuestas > 0;
  return (
    <section className="border-destructive/40 mt-12 max-w-xl rounded-xl border p-5">
      <h2 className="text-lg font-bold">Eliminar planilla</h2>
      <p className="text-muted-foreground mt-1 mb-4 text-sm">
        {enUso
          ? `La usan ${[
              planilla.asignaciones > 0 &&
                `${planilla.asignaciones} ${planilla.asignaciones === 1 ? "asignación" : "asignaciones"}`,
              planilla.encuestas > 0 &&
                `${planilla.encuestas} ${planilla.encuestas === 1 ? "encuesta" : "encuestas"}`,
            ]
              .filter(Boolean)
              .join(
                " y ",
              )}, así que no se puede eliminar. Puede que alguna sea de otra persona que usa tu planilla.`
          : "Nadie la usa. Se borran la planilla y todos sus bloques."}
      </p>
      {!enUso && (
        <Confirmar
          disparador={
            <>
              <Trash2 aria-hidden />
              Eliminar planilla
            </>
          }
          titulo="¿Eliminar la planilla?"
          descripcion={
            <>
              Se borrarán <strong>{planilla.nombre}</strong> y sus{" "}
              {planilla.bloques} bloques. No se puede deshacer.
            </>
          }
          confirmar="Eliminar planilla"
          confirmando="Eliminando…"
          accion={eliminarPlanilla}
          campos={{ id: planilla.id }}
          variante="outline"
          className="border-destructive/50 text-destructive h-11 px-4 text-base"
        />
      )}
    </section>
  );
}

function Cargando() {
  return (
    <div aria-busy="true" aria-label="Cargando planilla">
      <div className="bg-muted mb-3 h-4 w-48 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted mb-8 h-10 w-72 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-card h-96 animate-pulse rounded-xl border motion-reduce:animate-none" />
    </div>
  );
}
