import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { UserMinus } from "lucide-react";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { Confirmar } from "@/components/confirmar";
import { Copiar } from "@/components/copiar";
import { quitarParticipante } from "@/lib/asignaciones/acciones";
import {
  listarParticipantes,
  obtenerAsignacion,
  type DetalleAsignacion,
  type Participante,
} from "@/lib/asignaciones/datos";
import { fechaHora } from "@/lib/fechas";
import { origen } from "@/lib/origen";
import { SelectorMaximo } from "./selector-maximo";
import { INICIO } from "@/lib/rutas";

export const metadata: Metadata = { title: "Postulantes · Ayudantías" };

export default function PaginaPostulantes({
  params,
}: PageProps<"/asignaciones/[id]/postulantes">) {
  return (
    <Suspense fallback={<CargandoAsignacion />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]/postulantes">["params"];
}) {
  const { id } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) redirect(INICIO);
  if (asignacion.rol !== "encargado") redirect(`/asignaciones/${id}`);

  return (
    <>
      <EncabezadoAsignacion asignacion={asignacion} pestana="postulantes" />
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Participantes asignacion={asignacion} />
        <Invitacion asignacion={asignacion} />
      </div>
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
  const respondieron = participantes.filter((p) => p.disponibilidadEn).length;
  return (
    <section>
      <h2 className="text-lg font-bold">
        Participantes{" "}
        <span className="text-muted-foreground font-normal tabular-nums">
          ({participantes.length})
        </span>
      </h2>
      {participantes.length > 0 && (
        <p className="text-muted-foreground mt-1 mb-4">
          <span className="text-foreground font-semibold tabular-nums">
            {respondieron} de {participantes.length}
          </span>{" "}
          marcaron su disponibilidad.
        </p>
      )}
      {participantes.length === 0 ? (
        <div className="bg-card text-muted-foreground mt-4 rounded-xl border border-dashed p-8 text-center">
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
              <div className="min-w-0 flex-1 basis-56">
                <Link
                  href={`/asignaciones/${asignacion.id}/postulantes/${p.idSeleccion}`}
                  className="hover:text-primary focus-visible:outline-ring block truncate rounded-sm font-medium underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2"
                >
                  {p.nombre || p.email}
                  <span className="sr-only">: ver detalle</span>
                </Link>
                <p className="text-muted-foreground truncate text-sm">
                  {p.email}
                </p>
              </div>
              <EstadoRespuesta participante={p} />
              <SelectorMaximo
                idSeleccion={p.idSeleccion}
                valor={p.cantAyudantias}
                nombre={p.nombre || p.email}
              />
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

function EstadoRespuesta({ participante: p }: { participante: Participante }) {
  if (!p.disponibilidadEn)
    return (
      <span className="border-warning/70 bg-warning/20 rounded-md border px-2 py-0.5 text-sm font-medium">
        Sin responder
      </span>
    );
  return (
    <span className="text-muted-foreground text-sm">
      <span className="text-foreground font-medium">
        {p.bloquesMarcados === 1 ? "1 bloque" : `${p.bloquesMarcados} bloques`}
      </span>{" "}
      · {fechaHora(p.disponibilidadEn)}
    </span>
  );
}
