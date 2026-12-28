import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioAsignacion } from "@/components/formulario-asignacion";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { listarPlanillas } from "@/lib/asignaciones/datos";
import { crearEncuesta } from "@/lib/encuestas/acciones";

export const metadata: Metadata = { title: "Crear encuesta · Ayudantías" };

export default function PaginaNuevaEncuesta() {
  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis encuestas", href: "/encuestas" },
          { texto: "Crear encuesta" },
        ]}
      />
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Crear encuesta
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Elige un nombre y la planilla de bloques. Después compartes el enlace
        con tus alumnos.
      </p>
      <Suspense>
        <Formulario />
      </Suspense>
    </>
  );
}

async function Formulario() {
  const planillas = await listarPlanillas();
  return (
    <FormularioAsignacion
      accion={crearEncuesta}
      planillas={planillas}
      enlacePlanillas
      ejemploNombre="Por ejemplo: Ayudantía Cálculo I, paralelo 2"
      ayudaPlanilla="Los bloques que tus alumnos podrán marcar. No se puede cambiar después."
      enviar="Crear encuesta"
      enviando="Creando…"
      cancelar="/encuestas"
    />
  );
}
