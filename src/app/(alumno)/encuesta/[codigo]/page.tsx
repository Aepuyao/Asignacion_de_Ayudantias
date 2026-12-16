import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Aviso } from "@/components/aviso";
import {
  FormularioRespuesta,
  VistaRespuesta,
} from "@/components/encuesta/formulario-respuesta";
import { normalizarCodigo } from "@/lib/asignaciones/validacion";
import { EnVivo } from "@/components/encuesta/en-vivo";
import {
  obtenerEncuestaPublica,
  obtenerMapaPublico,
} from "@/lib/encuestas/datos";
import { sinBloqueados } from "@/lib/encuestas/votos";
import { fechaHora } from "@/lib/fechas";

export const metadata: Metadata = {
  title: "Encuesta de disponibilidad · Ayudantías",
  // El enlace es privado de cada curso: que no aparezca en buscadores.
  robots: { index: false, follow: false },
};

/**
 * Encuesta para alumnos (B01). Se ve con o sin sesión; el alumno responde con
 * su nombre y, desde el mismo navegador, puede volver a cambiar su respuesta.
 */
export default function PaginaEncuestaAlumno({
  params,
}: PageProps<"/encuesta/[codigo]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/encuesta/[codigo]">["params"];
}) {
  const escrito = decodeURIComponent((await params).codigo);
  const codigo = normalizarCodigo(escrito);
  // La cookie de la respuesta queda en la ruta con el código en mayúsculas.
  if (codigo !== escrito && codigo) redirect(`/encuesta/${codigo}`);

  const [encuesta, mapa] = await Promise.all([
    obtenerEncuestaPublica(codigo),
    obtenerMapaPublico(codigo),
  ]);
  if (!encuesta)
    return (
      <div className="mx-auto max-w-md pt-4 sm:pt-12">
        <div className="bg-card rounded-xl border p-6 shadow-sm sm:p-8">
          <h1 className="mb-4 text-[28px] leading-tight font-bold">
            Encuesta no encontrada
          </h1>
          <Aviso>
            El enlace no corresponde a ninguna encuesta. Puede que la hayan
            eliminado o que el enlace esté incompleto: pídeselo de nuevo a tu
            ayudante.
          </Aviso>
        </div>
      </div>
    );

  // Los votos en bloques bloqueados se conservan, pero el alumno los ve como
  // bloqueados y no los puede cambiar.
  const marcados = sinBloqueados(
    encuesta.respuesta?.bloques ?? [],
    new Set(encuesta.bloqueados),
  );

  return (
    <>
      <p className="text-muted-foreground mb-2 text-sm font-semibold">
        Encuesta de disponibilidad
      </p>
      <h1 className="text-[28px] leading-tight font-bold break-words sm:text-[32px]">
        {encuesta.nombre}
      </h1>
      <EnVivo codigo={encuesta.codigo} className="mt-2" />

      {encuesta.abierta ? (
        <>
          <p className="text-muted-foreground mt-2 mb-8 max-w-2xl">
            Marca todos los bloques en que podrías ir a ayudantía y guarda tu
            respuesta. No necesitas cuenta. Solo el ayudante verá tu nombre.
          </p>
          <FormularioRespuesta
            codigo={encuesta.codigo}
            bloques={encuesta.bloques}
            bloqueados={encuesta.bloqueados}
            mapa={mapa ?? { total: 0, conteos: {} }}
            nombre={encuesta.respuesta?.nombre ?? ""}
            marcados={marcados}
            respondidaEn={
              encuesta.respuesta
                ? fechaHora(encuesta.respuesta.respondidaEn)
                : null
            }
          />
        </>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          <Aviso tipo="aviso" className="max-w-2xl">
            La encuesta está cerrada y ya no recibe respuestas.
            {encuesta.respuesta
              ? " Abajo está la respuesta que enviaste."
              : " Si necesitas responder, pídele al ayudante que la vuelva a abrir."}
          </Aviso>
          {encuesta.respuesta && (
            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-bold">
                Respuesta de {encuesta.respuesta.nombre}
              </h2>
              <VistaRespuesta
                bloques={encuesta.bloques}
                bloqueados={encuesta.bloqueados}
                marcados={marcados}
              />
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Cargando() {
  return (
    <div aria-busy="true" aria-label="Cargando encuesta">
      <div className="bg-muted mb-3 h-4 w-40 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted mb-8 h-10 w-72 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-card h-96 animate-pulse rounded-xl border motion-reduce:animate-none" />
    </div>
  );
}
