import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotonUnirse } from "./boton";
import { buscarPorCodigo } from "@/lib/asignaciones/datos";
import { esCodigo, normalizarCodigo } from "@/lib/asignaciones/validacion";
import { Aviso } from "@/components/aviso";

export const metadata: Metadata = { title: "Unirse · Ayudantías" };

/**
 * Destino del enlace de invitación. Sin sesión, el proxy manda a ingreso y
 * vuelve aquí después. No se une al abrir la página (un GET no debe cambiar
 * datos): el usuario confirma con el botón.
 */
export default function PaginaUnirse({
  params,
}: PageProps<"/unirse/[codigo]">) {
  return (
    <div className="mx-auto max-w-md pt-4 sm:pt-12">
      <div className="bg-card rounded-xl border p-6 shadow-sm sm:p-8">
        <Suspense>
          <Contenido params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/unirse/[codigo]">["params"];
}) {
  const codigo = normalizarCodigo(decodeURIComponent((await params).codigo));

  if (!esCodigo(codigo))
    return (
      <>
        <h1 className="mb-4 text-[28px] leading-tight font-bold">
          Enlace no válido
        </h1>
        <Aviso>
          El enlace no tiene un código de asignación válido. Pídele al encargado
          que te lo envíe de nuevo.
        </Aviso>
      </>
    );

  // Si ya es encargado o participante, va directo a la asignación.
  const id = await buscarPorCodigo(codigo);
  if (id) redirect(`/asignaciones/${id}`);

  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold">
        Unirte a una asignación
      </h1>
      <p className="text-muted-foreground mt-2 mb-6">
        Te invitaron con el código{" "}
        <span className="text-foreground font-mono font-semibold tracking-wider">
          {codigo}
        </span>
        . Al unirte, el encargado podrá ver tu nombre y correo, y podrás marcar
        tu disponibilidad.
      </p>
      <BotonUnirse codigo={codigo} />
    </>
  );
}
