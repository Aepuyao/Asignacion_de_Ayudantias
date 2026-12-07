import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioRegistro } from "./formulario";

export const metadata: Metadata = { title: "Crear cuenta · Ayudantías" };

export default function PaginaRegistro() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Crear cuenta
      </h1>
      <p className="text-muted-foreground mt-2 mb-6">
        Con una cuenta puedes crear asignaciones o unirte a las de otros.
      </p>
      <Suspense>
        <FormularioRegistro />
      </Suspense>
    </>
  );
}
