import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioAsignacion } from "@/components/formulario-asignacion";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { listarPlanillas } from "@/lib/asignaciones/datos";
import { copiarPlanilla } from "@/lib/planillas/acciones";

export const metadata: Metadata = { title: "Copiar planilla · Ayudantías" };

export default function PaginaCopiarPlanilla() {
  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis planillas", href: "/planillas" },
          { texto: "Copiar planilla" },
        ]}
      />
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Copiar planilla
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Ponle un nombre a tu planilla y elige de cuál copiar los bloques.
        Después podrás agregar, editar y borrar bloques.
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
      accion={copiarPlanilla}
      planillas={planillas}
      ejemploNombre="Por ejemplo: Horario vespertino"
      etiquetaPlanilla="Copiar bloques de"
      ayudaPlanilla="La planilla original no cambia."
      enviar="Copiar planilla"
      enviando="Copiando…"
      cancelar="/planillas"
    />
  );
}
