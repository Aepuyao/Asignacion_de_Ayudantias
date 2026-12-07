import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LogOut, Pencil, UserMinus } from "lucide-react";
import { cn } from "cn";
import { Confirmar } from "@/components/confirmar";
import { Copiar } from "@/components/copiar";
import { EtiquetaRol } from "@/components/etiqueta-rol";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { buttonVariants } from "@/components/ui/button";
import {
  quitarParticipante,
  salirDeAsignacion,
} from "@/lib/asignaciones/acciones";
import {
  listarParticipantes,
  obtenerAsignacion,
  type DetalleAsignacion,
} from "@/lib/asignaciones/datos";
import { origen } from "@/lib/origen";

export const metadata: Metadata = { title: "Asignación · Ayudantías" };

export default function PaginaAsignacion({
  params,
}: PageProps<"/asignaciones/[id]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]">["params"];
}) {
  const { id } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) notFound();

  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis asignaciones", href: "/asignaciones" },
          { texto: asignacion.nombre },
        ]}
      />
      <div className="mb-8 flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <EtiquetaRol rol={asignacion.rol} />
          <h1 className="text-[28px] leading-tight font-bold break-words sm:text-[32px]">
            {asignacion.nombre}
          </h1>
          <p className="text-muted-foreground">
            {asignacion.rol === "encargado"
              ? `Planilla ${asignacion.planilla}`
              : `Encargado: ${asignacion.encargado.nombre || asignacion.encargado.email}`}
          </p>
        </div>
        {asignacion.rol === "encargado" ? (
          <Link
            href={`/asignaciones/${asignacion.id}/editar`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 px-4 text-base",
            )}
          >
            <Pencil aria-hidden />
            Editar
          </Link>
        ) : (
          <Confirmar
            disparador={
              <>
                <LogOut aria-hidden />
                Salir
              </>
            }
            titulo="¿Salir de la asignación?"
            descripcion={
              <>
                Dejarás de participar en <strong>{asignacion.nombre}</strong> y
                se borrará tu disponibilidad. Para volver necesitarás el código
                otra vez.
              </>
            }
            confirmar="Salir de la asignación"
            confirmando="Saliendo…"
            accion={salirDeAsignacion}
            campos={{ id: asignacion.id }}
            className="h-11 px-4 text-base"
          />
        )}
      </div>

      {asignacion.rol === "encargado" ? (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <Participantes asignacion={asignacion} />
          <Invitacion asignacion={asignacion} />
        </div>
      ) : (
        <div className="bg-card text-muted-foreground rounded-xl border p-6">
          Cuando el encargado defina los horarios podrás marcar aquí tu
          disponibilidad.
        </div>
      )}
    </>
  );
}

async function Invitacion({ asignacion }: { asignacion: DetalleAsignacion }) {
  const enlace = `${await origen()}/unirse/${asignacion.codigo}`;
  return (
    <aside className="bg-card flex h-fit flex-col gap-5 rounded-xl border p-5">
      <div>
        <h2 className="text-lg font-bold">Invitar ayudantes</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Comparte el enlace o el código. Quien lo use se une como participante.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground text-sm">Código</span>
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-2xl font-semibold tracking-widest tabular-nums">
            {asignacion.codigo}
          </span>
          <Copiar texto={asignacion.codigo} etiqueta="Copiar código" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground text-sm">Enlace</span>
        <p className="bg-muted rounded-lg px-3 py-2 font-mono text-sm break-all">
          {enlace}
        </p>
        <Copiar texto={enlace} etiqueta="Copiar enlace" />
      </div>
    </aside>
  );
}

async function Participantes({
  asignacion,
}: {
  asignacion: DetalleAsignacion;
}) {
  const participantes = await listarParticipantes(asignacion.id);
  return (
    <section>
      <h2 className="mb-4 text-lg font-bold">
        Participantes{" "}
        <span className="text-muted-foreground font-normal tabular-nums">
          ({participantes.length})
        </span>
      </h2>
      {participantes.length === 0 ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Aún no se ha unido nadie. Comparte el enlace o el código con tus
          ayudantes.
        </div>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {participantes.map((p) => (
            <li
              key={p.idSeleccion}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.nombre || p.email}</p>
                <p className="text-muted-foreground truncate text-sm">
                  {p.email}
                </p>
              </div>
              <Confirmar
                disparador={
                  <>
                    <UserMinus aria-hidden />
                    Quitar
                  </>
                }
                titulo="¿Quitar participante?"
                descripcion={
                  <>
                    <strong>{p.nombre || p.email}</strong> dejará de participar
                    en la asignación y se borrará su disponibilidad. Podrá
                    volver a unirse con el código.
                  </>
                }
                confirmar="Quitar participante"
                confirmando="Quitando…"
                accion={quitarParticipante}
                campos={{ seleccion: p.idSeleccion }}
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
    <div aria-busy="true" aria-label="Cargando asignación">
      <div className="bg-muted mb-3 h-4 w-48 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted mb-8 h-10 w-72 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-card h-48 animate-pulse rounded-xl border motion-reduce:animate-none" />
    </div>
  );
}
