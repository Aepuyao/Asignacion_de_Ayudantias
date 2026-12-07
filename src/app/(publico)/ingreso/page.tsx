import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioIngreso } from "./formulario";

export const metadata: Metadata = { title: "Ingresar · Ayudantías" };

export default function PaginaIngreso() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Ingresar
      </h1>
      <p className="text-muted-foreground mt-2 mb-6">
        Entra con tu correo para ver tus asignaciones.
      </p>
      {/* El formulario lee ?siguiente= y ?error= de la URL. */}
      <Suspense>
        <FormularioIngreso />
      </Suspense>
    </>
  );
}
