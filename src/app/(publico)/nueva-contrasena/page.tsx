import type { Metadata } from "next";
import { FormularioNuevaContrasena } from "./formulario";

export const metadata: Metadata = { title: "Nueva contraseña · Ayudantías" };

/** Se llega desde el enlace del correo de recuperación, ya con sesión. */
export default function PaginaNuevaContrasena() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Nueva contraseña
      </h1>
      <p className="text-muted-foreground mt-2 mb-6">
        Elige la contraseña con la que vas a ingresar desde ahora.
      </p>
      <FormularioNuevaContrasena />
    </>
  );
}
