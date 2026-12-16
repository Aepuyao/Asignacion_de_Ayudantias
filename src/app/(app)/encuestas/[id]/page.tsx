import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { cn } from "cn";
import { Aviso } from "@/components/aviso";
import { Confirmar } from "@/components/confirmar";
import { Copiar } from "@/components/copiar";
import { BotonEstado } from "@/components/encuesta/boton-estado";
import { EditorBloqueos } from "@/components/encuesta/editor-bloqueos";
import { EnVivo } from "@/components/encuesta/en-vivo";
import { EstadoEncuesta } from "@/components/encuesta/estado-encuesta";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { buttonVariants } from "@/components/ui/button";
import { borrarRespuesta } from "@/lib/encuestas/acciones";
import {
  listarRespuestas,
  obtenerBloquesEncuesta,
  obtenerEncuesta,
  type DetalleEncuesta,
} from "@/lib/encuestas/datos";
import { MAXIMO_RESPUESTAS } from "@/lib/encuestas/validacion";
import { fechaHora } from "@/lib/fechas";
import { origen } from "@/lib/origen";

export const metadata: Metadata = { title: "Encuesta · Ayudantías" };

export default function PaginaEncuesta({
  params,
}: PageProps<"/encuestas/[id]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/encuestas/[id]">["params"];
}) {
  const { id } = await params;
  const encuesta = await obtenerEncuesta(id);
  // RLS solo entrega las encuestas propias: cualquier otra vuelve a la lista.
  if (!encuesta) redirect("/encuestas");

  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis encuestas", href: "/encuestas" },
          { texto: encuesta.nombre },
        ]}
      />
      <div className="mb-8 flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <EstadoEncuesta abierta={encuesta.abierta} />
          <h1 className="text-[28px] leading-tight font-bold break-words sm:text-[32px]">
            {encuesta.nombre}
          </h1>
          <p className="text-muted-foreground">Planilla {encuesta.planilla}</p>
          <EnVivo codigo={encuesta.codigo} />
        </div>
        <div className="flex flex-wrap gap-2">
          <BotonEstado id={encuesta.id} abierta={encuesta.abierta} />
          <Link
            href={`/encuestas/${encuesta.id}/editar`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 px-4 text-base",
            )}
          >
            <Pencil aria-hidden />
            Editar
          </Link>
        </div>
      </div>

      <div className="mb-10">
        <Suspense
          fallback={
            <div className="bg-card h-96 animate-pulse rounded-xl border motion-reduce:animate-none" />
          }
        >
          <Bloques encuesta={encuesta} />
        </Suspense>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Respuestas encuesta={encuesta} />
        <Enlace encuesta={encuesta} />
      </div>
    </>
  );
}

async function Bloques({ encuesta }: { encuesta: DetalleEncuesta }) {
  const [{ bloques, bloqueados, votos }, respuestas] = await Promise.all([
    obtenerBloquesEncuesta(encuesta),
    listarRespuestas(encuesta.id),
  ]);
  return (
    <EditorBloqueos
      idEncuesta={encuesta.id}
      bloques={bloques}
      bloqueados={bloqueados}
      votos={votos}
      respuestas={respuestas.map((r) => ({ id: r.id, nombre: r.nombre }))}
    />
  );
}

async function Enlace({ encuesta }: { encuesta: DetalleEncuesta }) {
  const enlace = `${await origen()}/encuesta/${encuesta.codigo}`;
  return (
    <aside className="bg-card flex h-fit flex-col gap-5 rounded-xl border p-5">
      <div>
        <h2 className="text-lg font-bold">Enlace para tus alumnos</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Quien lo abra responde con su nombre, sin crear cuenta. Desde el mismo
          navegador puede volver a cambiar su respuesta.
        </p>
      </div>
      {!encuesta.abierta && (
        <Aviso tipo="aviso">
          La encuesta está cerrada: el enlace funciona, pero no recibe
          respuestas.
        </Aviso>
      )}
      <div className="flex flex-col gap-2">
        <p className="bg-muted rounded-lg px-3 py-2 font-mono text-sm break-all">
          {enlace}
        </p>
        <div className="flex flex-wrap gap-2">
          <Copiar texto={enlace} etiqueta="Copiar enlace" />
          <a
            href={enlace}
            target="_blank"
            rel="noopener"
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-11 px-3 text-base",
            )}
          >
            <ExternalLink aria-hidden />
            Ver como alumno
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        </div>
      </div>
    </aside>
  );
}

async function Respuestas({ encuesta }: { encuesta: DetalleEncuesta }) {
  const respuestas = await listarRespuestas(encuesta.id);
  return (
    <section>
      <h2 className="mb-4 text-lg font-bold">
        Respuestas{" "}
        <span className="text-muted-foreground font-normal tabular-nums">
          ({respuestas.length})
        </span>
      </h2>
      {respuestas.length >= MAXIMO_RESPUESTAS && (
        <Aviso tipo="aviso" className="mb-4">
          La encuesta llegó al máximo de {MAXIMO_RESPUESTAS} respuestas. Quien
          ya respondió puede cambiar su respuesta, pero no se aceptan nuevas.
        </Aviso>
      )}
      {respuestas.length === 0 ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Aún no responde nadie. Comparte el enlace con tus alumnos.
        </div>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {respuestas.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3"
            >
              <p className="min-w-0 flex-1 basis-48 font-medium break-words">
                {r.nombre}
              </p>
              <p className="text-muted-foreground text-sm">
                <span className="text-foreground font-medium">
                  {r.bloques === 0
                    ? "Ningún bloque"
                    : r.bloques === 1
                      ? "1 bloque"
                      : `${r.bloques} bloques`}
                </span>{" "}
                · {fechaHora(r.respondidaEn)}
              </p>
              <Confirmar
                disparador={
                  <>
                    <Trash2 aria-hidden />
                    <span className="sr-only sm:not-sr-only">Borrar</span>
                  </>
                }
                titulo="¿Borrar la respuesta?"
                descripcion={
                  <>
                    Se borrará la respuesta de <strong>{r.nombre}</strong>. Si
                    vuelve a abrir el enlace, podrá responder de nuevo.
                  </>
                }
                confirmar="Borrar respuesta"
                confirmando="Borrando…"
                accion={borrarRespuesta}
                campos={{ respuesta: r.id }}
                variante="ghost"
                className="text-muted-foreground h-11 px-3 text-base"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Cargando() {
  return (
    <div aria-busy="true" aria-label="Cargando encuesta">
      <div className="bg-muted mb-3 h-4 w-48 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted mb-8 h-10 w-72 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-card h-64 animate-pulse rounded-xl border motion-reduce:animate-none" />
    </div>
  );
}
