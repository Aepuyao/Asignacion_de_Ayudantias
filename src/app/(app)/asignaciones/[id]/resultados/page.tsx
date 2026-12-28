import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FileText, Mail, X } from "lucide-react";
import { cn } from "cn";
import {
  CargandoAsignacion,
  EncabezadoAsignacion,
} from "@/components/asignacion/encabezado";
import {
  AjustarHorario,
  type OpcionAjuste,
} from "@/components/asignacion/ajustar-horario";
import { IndicadorCobertura } from "@/components/asignacion/indicador-cobertura";
import { PanelGuardar } from "@/components/asignacion/panel-guardar";
import {
  ActualizarReporte,
  ReporteAsignacion,
} from "@/components/asignacion/reporte-asignacion";
import { buttonVariants } from "@/components/ui/button";
import {
  listarBloques,
  obtenerAsignacion,
  type DetalleAsignacion,
} from "@/lib/asignaciones/datos";
import {
  bloquea,
  conflictosAlAgregar,
  type Conflicto,
  type HorarioAjuste,
} from "@/lib/ajustes/conflictos";
import { fechaHora } from "@/lib/fechas";
import { obtenerEstadoGeneracion } from "@/lib/generacion/datos";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import {
  listarMisAyudantias,
  listarResultados,
  type CargaAyudante,
  type HorarioResultado,
} from "@/lib/resultados/datos";
import { obtenerReporte } from "@/lib/propuestas/datos";
import { armarVista } from "@/lib/propuestas/vista";
import { INICIO } from "@/lib/rutas";

export const metadata: Metadata = { title: "Resultados · Ayudantías" };

export default function PaginaResultados({
  params,
  searchParams,
}: PageProps<"/asignaciones/[id]/resultados">) {
  return (
    <Suspense fallback={<CargandoAsignacion />}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({
  params,
  searchParams,
}: {
  params: PageProps<"/asignaciones/[id]/resultados">["params"];
  searchParams: PageProps<"/asignaciones/[id]/resultados">["searchParams"];
}) {
  const [{ id }, consulta] = await Promise.all([params, searchParams]);
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion) redirect(INICIO);
  return asignacion.rol === "encargado" ? (
    <ResultadosEncargado
      asignacion={asignacion}
      conReporte={consulta.reporte === "1"}
    />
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
  conReporte,
}: {
  asignacion: DetalleAsignacion;
  /** El encargado pidió el reporte (?reporte=1): se calcula solo entonces. */
  conReporte: boolean;
}) {
  const [{ horarios, carga, exclusiones }, estado, reporte, bloques] =
    await Promise.all([
      listarResultados(asignacion.id),
      obtenerEstadoGeneracion(asignacion.id),
      conReporte ? obtenerReporte(asignacion.id) : null,
      conReporte ? listarBloques(asignacion.idPlanilla) : [],
    ]);
  const vista =
    reporte &&
    armarVista(reporte, {
      horarios: new Map(horarios.map((h) => [h.id, h])),
      // En una Franja, `etiqueta` es la del horario ("Paralelo 1"). Los
      // bloques propuestos no tienen horario, así que se nombran solo por día
      // y hora, igual que los horarios del reporte.
      bloques: new Map(bloques.map((b) => [b.id, { ...b, etiqueta: null }])),
      personas: new Map(carga.map((c) => [c.idSeleccion, nombreDe(c)])),
    });
  const ruta = `/asignaciones/${asignacion.id}/resultados`;

  return (
    <>
      <EncabezadoAsignacion asignacion={asignacion} pestana="resultados" />
      <PanelGuardar
        idAsignacion={asignacion.id}
        guardadaEn={estado.generadaEn ? fechaHora(estado.generadaEn) : null}
        hayHorarios={horarios.length > 0}
        cambiosDespues={estado.cambiosDespues}
      >
        <IndicadorCobertura
          idAsignacion={asignacion.id}
          cuposCubiertos={estado.cuposCubiertos}
          cuposTotales={estado.cuposTotales}
          guardada={estado.generadaEn !== null}
          pagina="resultados"
        />
      </PanelGuardar>

      {horarios.length === 0 ? (
        <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Todavía no hay horarios. Cuando los agregues, aquí verás cómo se arma
          la asignación mientras los participantes marcan su disponibilidad.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="flex min-w-0 flex-col gap-6">
            <section
              id="reporte"
              aria-labelledby="reporte-titulo"
              className="flex scroll-mt-4 flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h2 id="reporte-titulo" className="text-lg font-bold">
                    Reporte para completar la asignación
                  </h2>
                  {!vista && (
                    <p className="text-muted-foreground text-sm">
                      Diagnóstico de lo que falta y planes para completarla.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {vista ? (
                    <ActualizarReporte />
                  ) : (
                    <Link
                      href={`${ruta}?reporte=1#reporte`}
                      className={cn(buttonVariants(), "h-10 px-4")}
                    >
                      <FileText aria-hidden />
                      Generar reporte
                    </Link>
                  )}
                  {vista && (
                    <Link
                      href={ruta}
                      className={cn(
                        buttonVariants({ variant: "ghost" }),
                        "h-10 px-4",
                      )}
                    >
                      <X aria-hidden />
                      Cerrar reporte
                    </Link>
                  )}
                </div>
              </div>
              {vista && (
                <ReporteAsignacion
                  idAsignacion={asignacion.id}
                  reporte={vista}
                />
              )}
            </section>
            <h2 className="text-lg font-bold">
              Resultado por horario
              {!asignacion.generadaEn && (
                <span className="text-muted-foreground block text-sm font-normal">
                  Tentativo: los participantes lo verán cuando guardes la
                  asignación.
                </span>
              )}
            </h2>
            <TablaResultados
              horarios={horarios}
              carga={carga}
              exclusiones={exclusiones}
            />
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

const resumenHorario = (h: HorarioResultado) =>
  `${NOMBRE_DIA[h.dia]} ${rangoHoras(h.horaInicio, h.horaTermino)}${h.etiqueta ? ` (${h.etiqueta})` : ""}`;

function textoConflicto(
  c: Conflicto,
  porId: Map<string, HorarioResultado>,
): string {
  const otro = (id: string) => {
    const h = porId.get(id);
    return h ? resumenHorario(h) : "otro horario";
  };
  switch (c.tipo) {
    case "mismo-bloque":
      return `Ya está en ${otro(c.idHorario)}, del mismo bloque.`;
    case "choque":
      return `Se topa con ${otro(c.idHorario)}.`;
    case "no-disponible":
      return "No marcó este horario como disponible.";
    case "maximo":
      return `Ya tiene ${c.asignados} de ${c.maximo} ayudantías como máximo.`;
    case "excluido":
      return "La quitaste antes de este horario.";
  }
}

/** Arma, en el servidor, lo que necesita el diálogo de cada horario. */
function ajustesPorHorario(
  horarios: HorarioResultado[],
  carga: CargaAyudante[],
  exclusiones: string[],
) {
  const porId = new Map(horarios.map((h) => [h.id, h]));
  const excluidos = new Set(exclusiones);
  const todos: HorarioAjuste[] = horarios.map((h) => ({
    ...h,
    asignados: h.asignados.map((a) => a.idSeleccion),
  }));

  return new Map(
    todos.map((ha, i) => {
      const h = horarios[i];
      const opciones: OpcionAjuste[] = carga
        .filter((c) => !ha.asignados.includes(c.idSeleccion))
        .map((c) => {
          const conflictos = conflictosAlAgregar(ha, c, todos, excluidos);
          return {
            idSeleccion: c.idSeleccion,
            nombre: nombreDe(c),
            carga: `${c.asignados} de ${c.maximo}`,
            avisos: conflictos.map((x) => textoConflicto(x, porId)),
            bloqueada: bloquea(conflictos),
          };
        })
        // Primero quienes no tienen advertencias; los bloqueados al final.
        .sort(
          (a, b) =>
            Number(a.bloqueada) - Number(b.bloqueada) ||
            a.avisos.length - b.avisos.length,
        );
      return [
        h.id,
        <AjustarHorario
          key={h.id}
          idHorario={h.id}
          titulo={`${NOMBRE_DIA[h.dia]}, ${rangoHoras(h.horaInicio, h.horaTermino)}`}
          detalle={
            [h.bloque && `Bloque ${h.bloque}`, h.etiqueta]
              .filter(Boolean)
              .join(" · ") || "Sin etiqueta"
          }
          cupos={h.cupos}
          asignados={h.asignados.map((a) => ({
            idSeleccion: a.idSeleccion,
            nombre: nombreDe(a),
            origen: a.origen,
          }))}
          opciones={opciones}
        />,
      ];
    }),
  );
}

function TablaResultados({
  horarios,
  carga,
  exclusiones,
}: {
  horarios: HorarioResultado[];
  carga: CargaAyudante[];
  exclusiones: string[];
}) {
  const destacada = (h: HorarioResultado) => h.asignados.length < h.cupos;
  const ajustar = ajustesPorHorario(horarios, carga, exclusiones);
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
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Ajustes</span>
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
                <td className="px-4 py-3 text-right">{ajustar.get(h.id)}</td>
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
            <div className="flex items-end justify-between gap-3">
              <ListaAsignados h={h} />
              {ajustar.get(h.id)}
            </div>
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
          El encargado todavía no guarda la asignación. Mientras tanto, revisa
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
