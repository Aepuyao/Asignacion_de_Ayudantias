import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { GrillaPostulante } from "@/components/asignacion/grilla-postulante";
import { Aviso } from "@/components/aviso";
import { obtenerAsignacion } from "@/lib/asignaciones/datos";
import { fechaHora } from "@/lib/fechas";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import {
  obtenerDetallePostulante,
  type DetallePostulante,
} from "@/lib/postulantes/datos";
import { INICIO } from "@/lib/rutas";

export const metadata: Metadata = { title: "Postulante · Ayudantías" };

export default function PaginaPostulante({
  params,
}: PageProps<"/asignaciones/[id]/postulantes/[seleccion]">) {
  return (
    <Suspense fallback={<CargandoAsignacion />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]/postulantes/[seleccion]">["params"];
}) {
  const { id, seleccion } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) redirect(INICIO);
  // Solo el encargado ve el detalle: un participante vuelve a su vista.
  if (asignacion.rol !== "encargado") redirect(`/asignaciones/${id}`);
  const postulante = await obtenerDetallePostulante(asignacion, seleccion);
  // Por ejemplo, si el encargado lo quitó o el enlace es de otra asignación.
  if (!postulante) redirect(`/asignaciones/${id}/postulantes`);

  const generada = asignacion.generadaEn !== null;
  const textoAsignado = generada ? "Asignado" : "Asignación tentativa";
  const nombre = postulante.nombre || postulante.email;

  return (
    <>
      <EncabezadoAsignacion asignacion={asignacion} pestana="postulantes" />
      <Link
        href={`/asignaciones/${id}/postulantes`}
        className="text-muted-foreground hover:text-foreground focus-visible:outline-ring mb-4 inline-flex h-11 items-center gap-1.5 rounded-md font-medium focus-visible:outline-3 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Volver a postulantes
      </Link>

      <div className="mb-6">
        <h2 className="text-2xl leading-tight font-bold break-words">
          {nombre}
        </h2>
        <p className="text-muted-foreground break-all">{postulante.email}</p>
      </div>

      <dl className="mb-8 grid gap-3 sm:grid-cols-3">
        <Dato titulo="Máximo de ayudantías">{postulante.cantAyudantias}</Dato>
        <Dato titulo="Última respuesta">
          {postulante.disponibilidadEn
            ? fechaHora(postulante.disponibilidadEn)
            : "Sin responder"}
        </Dato>
        <Dato
          titulo={generada ? "Ayudantías asignadas" : "Asignación tentativa"}
        >
          {postulante.asignadas} de {postulante.cantAyudantias}
        </Dato>
      </dl>

      {!postulante.disponibilidadEn ? (
        <Aviso tipo="aviso" className="mb-6">
          {nombre} todavía no ha marcado su disponibilidad.
        </Aviso>
      ) : (
        postulante.conHorarios + postulante.propuestos === 0 && (
          <Aviso tipo="aviso" className="mb-6">
            {nombre} desmarcó todos sus bloques.
          </Aviso>
        )
      )}
      {!generada && postulante.asignadas > 0 && (
        <p className="text-muted-foreground mb-6">
          La asignación todavía no se genera: los horarios asignados son
          tentativos y {nombre} aún no los ve.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="grilla-titulo" className="min-w-0">
          <h3 id="grilla-titulo" className="mb-3 text-lg font-bold">
            Disponibilidad
          </h3>
          <GrillaPostulante
            bloques={postulante.bloquesPlanilla}
            detalle={postulante.bloques}
            textoAsignado={textoAsignado}
          />
        </section>
        <ListaBloques postulante={postulante} textoAsignado={textoAsignado} />
      </div>
    </>
  );
}

function Dato({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card rounded-xl border px-4 py-3">
      <dt className="text-muted-foreground text-sm">{titulo}</dt>
      <dd className="text-lg font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

/** Los mismos bloques como lista ordenada por día y hora. */
function ListaBloques({
  postulante: p,
  textoAsignado,
}: {
  postulante: DetallePostulante;
  textoAsignado: string;
}) {
  return (
    <section aria-labelledby="lista-titulo" className="flex flex-col gap-3">
      <div>
        <h3 id="lista-titulo" className="text-lg font-bold">
          Bloques marcados
        </h3>
        <p className="text-muted-foreground text-sm">
          {p.conHorarios} con horarios · {p.propuestos} sin horario
        </p>
      </div>
      {p.bloques.length === 0 ? (
        <p className="bg-card text-muted-foreground rounded-xl border border-dashed p-6 text-center">
          No hay bloques marcados.
        </p>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {p.bloques.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 px-4 py-3">
              <p className="font-medium">
                {NOMBRE_DIA[b.dia]}{" "}
                <span className="tabular-nums">
                  {rangoHoras(b.horaInicio, b.horaTermino)}
                </span>
                {b.etiqueta && (
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    · bloque {b.etiqueta}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground text-sm">
                {!b.marcado
                  ? "No lo marcó"
                  : b.conHorarios
                    ? "Con horarios"
                    : "Sin horario: podría hacer ayudantía si se necesita"}
              </p>
              {b.asignado.length > 0 && (
                <p className="text-primary text-sm font-semibold">
                  {textoAsignado}:{" "}
                  {b.asignado
                    .map(
                      (a) =>
                        `${a.etiqueta ?? "horario sin etiqueta"}${a.manual ? " (manual)" : ""}`,
                    )
                    .join(", ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
