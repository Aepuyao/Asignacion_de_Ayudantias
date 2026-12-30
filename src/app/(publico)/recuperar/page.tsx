import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioRecuperar } from "./formulario";

export const metadata: Metadata = {
  title: "Recuperar contraseña · Ayudantías",
};

export default function PaginaRecuperar() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Recuperar contraseña
      </h1>
      <p className="text-muted-foreground mt-2 mb-6">
        Escribe el correo de tu cuenta y te enviaremos un enlace para crear una
        contraseña nueva.
      </p>
      {/* El formulario lee ?error= de la URL. */}
      <Suspense>
        <FormularioRecuperar />
      </Suspense>
    </>
  );
}
