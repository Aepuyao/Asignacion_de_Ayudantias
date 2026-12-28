import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioAsignacion } from "@/components/formulario-asignacion";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { crearAsignacion } from "@/lib/asignaciones/acciones";
import { listarPlanillas } from "@/lib/asignaciones/datos";

export const metadata: Metadata = { title: "Crear asignación · Ayudantías" };

export default function PaginaNuevaAsignacion() {
  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis asignaciones", href: "/asignaciones" },
          { texto: "Crear asignación" },
        ]}
      />
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Crear asignación
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Elige un nombre y la planilla de bloques. Después compartes el código
        con los ayudantes.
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
      accion={crearAsignacion}
      planillas={planillas}
      enlacePlanillas
      enviar="Crear asignación"
      enviando="Creando…"
      cancelar="/asignaciones"
    />
  );
}
