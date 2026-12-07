import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DemoGrilla } from "./demo";
import { listarBloques } from "@/lib/asignaciones/datos";

export const metadata: Metadata = { title: "Grilla horaria · Demo" };

/** Id fijo de la planilla USM (migración 20261206120000_planilla_usm.sql). */
const PLANILLA_USM = "00000000-0000-4000-8000-000000000001";

/**
 * Página para probar la grilla horaria con la planilla USM. Solo existe en
 * desarrollo (npm run dev).
 */
export default function PaginaDemoGrilla() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Grilla horaria
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Demostración del componente con la planilla USM. Solo se ve en
        desarrollo y no guarda nada.
      </p>
      <Suspense>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const bloques = await listarBloques(PLANILLA_USM);
  return <DemoGrilla bloques={bloques} />;
}
