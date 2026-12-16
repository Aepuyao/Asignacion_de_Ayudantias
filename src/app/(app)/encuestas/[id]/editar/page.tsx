import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { Confirmar } from "@/components/confirmar";
import { FormularioAsignacion } from "@/components/formulario-asignacion";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { editarEncuesta, eliminarEncuesta } from "@/lib/encuestas/acciones";
import { obtenerEncuesta } from "@/lib/encuestas/datos";

export const metadata: Metadata = { title: "Editar encuesta · Ayudantías" };

export default function PaginaEditarEncuesta({
  params,
}: PageProps<"/encuestas/[id]/editar">) {
  return (
    <Suspense>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/encuestas/[id]/editar">["params"];
}) {
  const { id } = await params;
  const encuesta = await obtenerEncuesta(id);
  if (!encuesta) redirect("/encuestas");

  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis encuestas", href: "/encuestas" },
          { texto: encuesta.nombre, href: `/encuestas/${encuesta.id}` },
          { texto: "Editar" },
        ]}
      />
      <h1 className="mb-8 text-[28px] leading-tight font-bold sm:text-[32px]">
        Editar encuesta
      </h1>
      <FormularioAsignacion
        accion={editarEncuesta}
        planillas={[
          {
            id: encuesta.idPlanilla,
            nombre: encuesta.planilla,
            predefinida: false,
          },
        ]}
        id={encuesta.id}
        nombre={encuesta.nombre}
        planilla={encuesta.idPlanilla}
        planillaFija
        ayudaPlanillaFija="La planilla de una encuesta no se puede cambiar. Si necesitas otra, crea una encuesta nueva."
        enviar="Guardar cambios"
        enviando="Guardando…"
        cancelar={`/encuestas/${encuesta.id}`}
      />

      <section className="border-destructive/40 mt-12 max-w-xl rounded-xl border p-5">
        <h2 className="text-lg font-bold">Eliminar encuesta</h2>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">
          Se borran todas sus respuestas y el enlace deja de funcionar. No se
          puede deshacer.
        </p>
        <Confirmar
          disparador={
            <>
              <Trash2 aria-hidden />
              Eliminar encuesta
            </>
          }
          titulo="¿Eliminar la encuesta?"
          descripcion={
            <>
              Se borrará <strong>{encuesta.nombre}</strong>
              {encuesta.respuestas === 0
                ? ""
                : encuesta.respuestas === 1
                  ? " con su respuesta"
                  : ` con sus ${encuesta.respuestas} respuestas`}
              . No se puede deshacer.
            </>
          }
          confirmar="Eliminar encuesta"
          confirmando="Eliminando…"
          accion={eliminarEncuesta}
          campos={{ id: encuesta.id }}
          variante="destructive"
          className="h-11 px-4 text-base"
        />
      </section>
    </>
  );
}
