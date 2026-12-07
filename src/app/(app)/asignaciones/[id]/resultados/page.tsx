import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Mail } from "lucide-react";
import { cn } from "cn";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import { PanelGenerar } from "@/components/asignacion/panel-generar";
import { Aviso } from "@/components/aviso";
import { buttonVariants } from "@/components/ui/button";
import {
  obtenerAsignacion,
  type DetalleAsignacion,
} from "@/lib/asignaciones/datos";
import { fechaHora } from "@/lib/fechas";
import { obtenerEstadoGeneracion } from "@/lib/generacion/datos";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import {
  listarMisAyudantias,
  listarResultados,
  type HorarioResultado,
} from "@/lib/resultados/datos";

export const metadata: Metadata = { title: "Resultados · Ayudantías" };

export default function PaginaResultados({
  params,
}: PageProps<"/asignaciones/[id]/resultados">) {
  return (
    <Suspense fallback={<CargandoAsignacion />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({
  params,
}: {
  params: PageProps<"/asignaciones/[id]/resultados">["params"];
}) {
  const { id } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) notFound();
  return asignacion.rol === "encargado" ? (
    <ResultadosEncargado asignacion={asignacion} />
  ) : (
    <MisAyudantias asignacion={asignacion} />
  );
}

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

const nombreDe = (p: { nombre: string; email: string }) => p.nombre || p.email;

function DescripcionHorario({ h }: { h: HorarioResultado }) {
  return (
    <>
      <span className="font-semibold">
        {NOMBRE_DIA[h.dia]}, {rangoHoras(h.horaInicio, h.horaTermino)}
      </span>
      <span className="text-muted-foreground block text-sm">
        {[h.bloque && `Bloque ${h.bloque}`, h.etiqueta]
          .filter(Boolean)
          .join(" · ") || "Sin etiqueta"}
      </span>
    </>
  );
}

// ---------------------------------------------------------------------------
// Encargado
// ---------------------------------------------------------------------------

async function ResultadosEncargado({
  asignacion,
}: {
  asignacion: DetalleAsignacion;
}) {
  const [{ horarios, carga }, estado] = await Promise.all([
    listarResultados(asignacion.id),
    obtenerEstadoGeneracion(asignacion.id),
  ]);
  const sinCubrir = horarios.filter((h) => h.asignados.length < h.cupos);
  const faltan = sinCubrir.reduce(
    (s, h) => s + h.cupos - h.asignados.length,
    0,
  );

  return (
    <>
      <EncabezadoAsignacion asignacion={asignacion} pestana="resultados" />
      <PanelGenerar
        idAsignacion={asignacion.id}
        estado={estado}
        generadaEn={estado.generadaEn ? fechaHora(estado.generadaEn) : null}
        hayHorarios={horarios.length > 0}
      />

      {!asignacion.generadaEn ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Todavía no generas la asignación. Cuando lo hagas, aquí verás quién
          quedó en cada horario.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className="text-lg font-bold">Resultado por horario</h2>
            {sinCubrir.length > 0 ? (
              <Aviso tipo="aviso">
                <strong>
                  {sinCubrir.length === 1
                    ? "Un horario quedó sin cubrir"
                    : `${sinCubrir.length} horarios quedaron sin cubrir`}
                </strong>{" "}
                ({plural(faltan, "cupo libre", "cupos libres")}). Están
                destacados en la tabla.
              </Aviso>
            ) : (
              <Aviso tipo="exito">Todos los cupos quedaron cubiertos.</Aviso>
            )}
            <TablaResultados horarios={horarios} />
          </section>
          <Carga carga={carga} />
        </div>
      )}
    </>
  );
}

function EstadoCupos({ h }: { h: HorarioResultado }) {
  const faltan = h.cupos - h.asignados.length;
  return faltan > 0 ? (
    <span className="bg-warning/20 border-warning/70 inline-block rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap">
      Sin cubrir: {faltan === 1 ? "falta 1" : `faltan ${faltan}`}
    </span>
  ) : (
    <span className="text-primary text-sm font-semibold whitespace-nowrap">
      Cubierto
    </span>
  );
}

function ListaAsignados({ h }: { h: HorarioResultado }) {
  if (h.asignados.length === 0)
    return <span className="text-muted-foreground italic">Nadie</span>;
  return (
    <ul className="flex flex-col gap-0.5">
      {h.asignados.map((a) => (
        <li key={a.idSeleccion}>
          {nombreDe(a)}
          {a.origen === "manual" && (
            <span className="text-muted-foreground text-sm"> · manual</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function TablaResultados({ horarios }: { horarios: HorarioResultado[] }) {
  const destacada = (h: HorarioResultado) => h.asignados.length < h.cupos;
  return (
    <>
      {/* Escritorio: tabla. */}
      <div className="bg-card hidden overflow-hidden rounded-xl border md:block">
        <table className="w-full text-left">
          <thead className="bg-muted/60 text-muted-foreground text-sm">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Horario
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Ayudantes
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Cupos
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Estado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {horarios.map((h) => (
              <tr
                key={h.id}
                className={cn("align-top", destacada(h) && "bg-warning/10")}
              >
                <td className="px-4 py-3">
                  <DescripcionHorario h={h} />
                </td>
                <td className="px-4 py-3">
                  <ListaAsignados h={h} />
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {Math.min(h.asignados.length, h.cupos)}/{h.cupos}
                </td>
                <td className="px-4 py-3">
                  <EstadoCupos h={h} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: una tarjeta por horario. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {horarios.map((h) => (
          <li
            key={h.id}
            className={cn(
              "bg-card flex flex-col gap-3 rounded-xl border p-4",
              destacada(h) && "border-warning/70 bg-warning/10",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <DescripcionHorario h={h} />
              </div>
              <EstadoCupos h={h} />
            </div>
            <ListaAsignados h={h} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Carga({
  carga,
}: {
  carga: Awaited<ReturnType<typeof listarResultados>>["carga"];
}) {
  return (
    <aside className="bg-card flex h-fit flex-col gap-3 rounded-xl border p-5">
      <h2 className="text-lg font-bold">Carga por ayudante</h2>
      {carga.length === 0 ? (
        <p className="text-muted-foreground text-sm">No hay participantes.</p>
      ) : (
        <ul className="divide-y">
          {carga.map((c) => (
            <li
              key={c.idSeleccion}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0 truncate">{nombreDe(c)}</span>
              <span
                className={cn(
                  "text-sm whitespace-nowrap tabular-nums",
                  c.asignados === 0 ? "text-muted-foreground" : "font-semibold",
                )}
              >
                {c.asignados} de {c.maximo}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Participante
// ---------------------------------------------------------------------------

async function MisAyudantias({
  asignacion,
}: {
  asignacion: DetalleAsignacion;
}) {
  const mias = asignacion.generadaEn
    ? await listarMisAyudantias(asignacion.id)
    : [];
  const encargado = asignacion.encargado;

  return (
    <>
      <EncabezadoAsignacion asignacion={asignacion} pestana="mis-ayudantias" />
      {!asignacion.generadaEn ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          El encargado todavía no genera la asignación. Mientras tanto, revisa
          que tu{" "}
          <Link
            href={`/asignaciones/${asignacion.id}`}
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            disponibilidad
          </Link>{" "}
          esté al día.
        </div>
      ) : (
        <div className="flex max-w-2xl flex-col gap-6">
          <p className="text-lg">
            {mias.length === 0 ? (
              "No quedaste en ningún horario de esta asignación."
            ) : (
              <>
                Quedaste en{" "}
                <strong>{plural(mias.length, "horario", "horarios")}</strong>.
              </>
            )}
          </p>
          {mias.length > 0 && (
            <ul className="flex flex-col gap-3">
              {mias.map((h) => (
                <li key={h.id} className="bg-card rounded-xl border p-4">
                  <DescripcionHorario h={h} />
                </li>
              ))}
            </ul>
          )}
          <section className="bg-card flex flex-col gap-3 rounded-xl border p-5">
            <h2 className="font-bold">
              {mias.length > 0 ? "¿No puedes en alguno?" : "¿Tienes dudas?"}
            </h2>
            <p className="text-muted-foreground">
              Avísale a {encargado.nombre || "el encargado"}
              {encargado.email && (
                <>
                  : <span className="text-foreground">{encargado.email}</span>
                </>
              )}
              .
            </p>
            {encargado.email && (
              <a
                href={`mailto:${encargado.email}?subject=${encodeURIComponent(`Ayudantías: ${asignacion.nombre}`)}`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-11 w-fit px-4 text-base",
                )}
              >
                <Mail aria-hidden />
                Escribir un correo
              </a>
            )}
          </section>
        </div>
      )}
    </>
  );
}
