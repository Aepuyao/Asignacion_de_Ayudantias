"use client";

import { Ban, Check, LoaderCircle } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import {
  GrillaHoraria,
  LeyendaCalor,
  LeyendaGrilla,
  type EstadoCelda,
} from "@/components/grilla-horaria";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Bloque } from "@/lib/asignaciones/datos";
import { bloquearBloques } from "@/lib/encuestas/acciones";
import {
  agregar,
  confirmar,
  crearEstado,
  descartar,
  sincronizar,
  visibles,
} from "@/lib/encuestas/bloqueos";
import {
  alumnosQueVotaron,
  contarVotos,
  nivelCalor,
  quienesPueden,
  textoConteo,
  type Persona,
  type Voto,
} from "@/lib/encuestas/votos";
import {
  SUGERENCIAS_POR_DEFECTO,
  sugerirHorarios,
} from "@/lib/encuestas/sugerencias";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import { PanelSugerencias } from "./panel-sugerencias";

interface Props {
  idEncuesta: string;
  bloques: Bloque[];
  bloqueados: string[];
  votos: Voto[];
  /** Alumnos que respondieron: el total del mapa y los nombres por bloque. */
  respuestas: Persona[];
}

/** Bloques que esperan confirmación porque ya tienen votos. */
interface Pendiente {
  ids: string[];
  alumnos: number;
}

const alumnos = (n: number) => (n === 1 ? "1 alumno" : `${n} alumnos`);

/**
 * Mapa de disponibilidad de la encuesta para el ayudante (B02, B03). Sin
 * editar, es un mapa de calor con cuántos alumnos pueden en cada bloque; al
 * elegir un bloque, muestra quiénes pueden y quiénes no. En modo *Bloquear*,
 * cada clic o arrastre bloquea o desbloquea bloques y se guarda al instante;
 * si falla, se descarta con un aviso. Antes de bloquear bloques con votos,
 * pide confirmar.
 */
export function EditorBloqueos({
  idEncuesta,
  bloques,
  bloqueados: iniciales,
  votos,
  respuestas,
}: Props) {
  const [estadoBloqueos, setEstadoBloqueos] = useState(() =>
    crearEstado(iniciales),
  );
  // Si el servidor manda otros bloqueados (por ejemplo, al refrescar la
  // página), pasan a ser lo confirmado. Se ajusta durante el render, como
  // recomienda React para el estado que depende de las props.
  const sincronizado = sincronizar(estadoBloqueos, iniciales);
  if (sincronizado !== estadoBloqueos) setEstadoBloqueos(sincronizado);
  const bloqueados = useMemo(() => visibles(sincronizado), [sincronizado]);

  const [editando, setEditando] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const total = respuestas.length;

  // Sugerencias de horario (B04): se recalculan con los votos y bloqueos
  // actuales, también los que llegan en vivo.
  const [paralelos, setParalelos] = useState<1 | 2>(1);
  const [cantidad, setCantidad] = useState(SUGERENCIAS_POR_DEFECTO);
  // La sugerencia destacada se recuerda por sus bloques y no por su
  // posición, que cambia cuando llegan respuestas nuevas.
  const [destacada, setDestacada] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Los cambios se guardan en orden, uno tras otro.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const siguienteId = useRef(0);
  const guardando = sincronizado.pendientes.length > 0;

  const cuenta = useMemo(
    () => contarVotos(votos, bloqueados),
    [votos, bloqueados],
  );

  const guardar = useCallback(
    (ids: string[], bloquear: boolean) => {
      const id = ++siguienteId.current;
      setEstadoBloqueos((e) => agregar(e, { id, ids, bloquear }));
      setError(null);
      cola.current = cola.current.then(async () => {
        const r = await bloquearBloques(idEncuesta, ids, bloquear).catch(
          () =>
            ({
              ok: false,
              error: "No se pudo guardar el último cambio. Revisa tu conexión.",
            }) as const,
        );
        // Si falla, el cambio se descarta: la pantalla vuelve a lo que la
        // base de datos tiene, con los demás cambios pendientes encima.
        setEstadoBloqueos((e) => (r.ok ? confirmar(e, id) : descartar(e, id)));
        if (!r.ok) setError(r.error);
      });
    },
    [idEncuesta],
  );

  const seleccionar = useCallback(
    (ids: string[], bloquear: boolean) => {
      const conVotos = bloquear ? alumnosQueVotaron(votos, ids) : 0;
      if (conVotos > 0) setPendiente({ ids, alumnos: conVotos });
      else guardar(ids, bloquear);
    },
    [guardar, votos],
  );

  const sugerencias = useMemo(
    () =>
      sugerirHorarios({
        bloques,
        bloqueados,
        votos,
        respuestas,
        paralelos,
        cantidad,
      }),
    [bloques, bloqueados, votos, respuestas, paralelos, cantidad],
  );
  const indiceDestacada = sugerencias.findIndex(
    (s) => s.bloques.join("+") === destacada,
  );
  const destacados = useMemo(
    () => new Set(sugerencias[indiceDestacada]?.bloques ?? []),
    [sugerencias, indiceDestacada],
  );

  const estado = useCallback(
    (b: Bloque): EstadoCelda => {
      const resaltada = !editando && (b.id === elegido || destacados.has(b.id));
      if (bloqueados.has(b.id))
        return editando
          ? { texto: "Bloqueado" }
          : { tono: "atenuado", texto: "Bloqueado", resaltada };
      if (editando) return {};
      const n = cuenta.get(b.id) ?? 0;
      const nivel = nivelCalor(n, total);
      return {
        texto: total === 0 ? undefined : textoConteo(n, total),
        calor: nivel === 0 ? undefined : nivel,
        resaltada,
      };
    },
    [bloqueados, cuenta, destacados, editando, elegido, total],
  );

  const n = bloqueados.size;
  return (
    <section className="flex flex-col gap-4" aria-labelledby="bloques-titulo">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="bloques-titulo" className="text-lg font-bold">
            Mapa de disponibilidad
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {editando
              ? "Haz clic en los bloques en que no puedes hacer ayudantía (o arrastra para marcar varios). Los alumnos no podrán votar por ellos. Cada cambio se guarda solo."
              : "Cuántos alumnos pueden en cada bloque: mientras más intenso el color, más pueden. Elige un bloque para ver quiénes. Bloquea los bloques en que no puedes hacer ayudantía para que no los voten."}
          </p>
        </div>
        <Button
          type="button"
          variant={editando ? "default" : "outline"}
          aria-pressed={editando}
          onClick={() => setEditando((e) => !e)}
          className="h-11 px-4 text-base"
        >
          {editando ? <Check aria-hidden /> : <Ban aria-hidden />}
          {editando ? "Listo" : "Bloquear bloques"}
        </Button>
      </div>

      {error && <Aviso>{error}</Aviso>}

      <GrillaHoraria
        bloques={bloques}
        titulo={
          editando
            ? "Bloques de la encuesta, marca los que quieres bloquear"
            : "Bloques de la encuesta"
        }
        estado={estado}
        seleccionados={editando ? bloqueados : undefined}
        onSeleccionar={editando ? seleccionar : undefined}
        onActivar={
          editando
            ? undefined
            : (b) => setElegido((id) => (id === b.id ? null : b.id))
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          {!editando && total > 0 && <LeyendaCalor />}
          <LeyendaGrilla
            items={
              editando
                ? [
                    { muestra: "disponible", texto: "Disponible" },
                    { muestra: "marcado", texto: "Bloqueado" },
                    { muestra: "libre", texto: "Bloque libre" },
                  ]
                : [
                    { muestra: "atenuado", texto: "Bloqueado" },
                    { muestra: "libre", texto: "Bloque libre" },
                  ]
            }
          />
        </div>
        <p
          role="status"
          className="text-muted-foreground flex items-center gap-1.5 text-sm"
        >
          {guardando ? (
            <>
              <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden
              />
              Guardando…
            </>
          ) : n === 0 ? (
            "Ningún bloque bloqueado"
          ) : n === 1 ? (
            "1 bloque bloqueado"
          ) : (
            `${n} bloques bloqueados`
          )}
        </p>
      </div>

      {!editando && elegido && (
        <DetalleBloque
          bloque={bloques.find((b) => b.id === elegido)}
          bloqueado={bloqueados.has(elegido)}
          votos={votos}
          respuestas={respuestas}
          alCerrar={() => setElegido(null)}
        />
      )}

      {!editando && (
        <PanelSugerencias
          sugerencias={sugerencias}
          bloques={bloques}
          paralelos={paralelos}
          cantidad={cantidad}
          total={total}
          elegida={indiceDestacada === -1 ? null : indiceDestacada}
          alCambiarParalelos={(p) => {
            setParalelos(p);
            setDestacada(null);
          }}
          alCambiarCantidad={setCantidad}
          alElegir={(i) =>
            setDestacada(i === null ? null : sugerencias[i].bloques.join("+"))
          }
        />
      )}

      <AlertDialog
        open={pendiente !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setPendiente(null);
        }}
      >
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold">
              {pendiente && pendiente.ids.length > 1
                ? "¿Bloquear estos bloques?"
                : "¿Bloquear este bloque?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              {pendiente &&
                (pendiente.ids.length > 1
                  ? `${alumnos(pendiente.alumnos)} ${pendiente.alumnos === 1 ? "marcó" : "marcaron"} alguno de estos bloques. `
                  : `${alumnos(pendiente.alumnos)} ${pendiente.alumnos === 1 ? "marcó" : "marcaron"} este bloque. `)}
              Sus votos no se borran, pero no cuentan mientras el bloque esté
              bloqueado. Si lo desbloqueas, vuelven a contar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4 text-base">
              Cancelar
            </AlertDialogCancel>
            <Button
              type="button"
              className="h-11 px-4 text-base"
              onClick={() => {
                if (pendiente) guardar(pendiente.ids, true);
                setPendiente(null);
              }}
            >
              Bloquear
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** Quiénes pueden y quiénes no en el bloque elegido del mapa. */
function DetalleBloque({
  bloque,
  bloqueado,
  votos,
  respuestas,
  alCerrar,
}: {
  bloque: Bloque | undefined;
  bloqueado: boolean;
  votos: Voto[];
  respuestas: Persona[];
  alCerrar: () => void;
}) {
  if (!bloque) return null;
  const { pueden, noPueden } = quienesPueden(votos, respuestas, bloque.id);
  const titulo = `${NOMBRE_DIA[bloque.dia]}, ${rangoHoras(bloque.horaInicio, bloque.horaTermino)}`;
  return (
    <section
      aria-label={`Detalle del bloque ${titulo}`}
      className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-heading text-lg font-semibold">
          {titulo}
          {bloque.etiqueta && (
            <span className="text-muted-foreground font-normal">
              {" "}
              · bloque {bloque.etiqueta}
            </span>
          )}
        </h3>
        <Button
          type="button"
          variant="ghost"
          onClick={alCerrar}
          className="h-11 px-3 text-base"
        >
          Cerrar
        </Button>
      </div>
      {bloqueado ? (
        <p className="text-muted-foreground text-sm">
          Bloque bloqueado: sus votos no cuentan.{" "}
          {pueden.length > 0 &&
            `${alumnos(pueden.length)} ${pueden.length === 1 ? "lo había marcado" : "lo habían marcado"}; si lo desbloqueas, vuelven a contar.`}
        </p>
      ) : respuestas.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aún no responde nadie.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <ListaPersonas titulo="Pueden" personas={pueden} />
          <ListaPersonas titulo="No pueden" personas={noPueden} />
        </div>
      )}
    </section>
  );
}

function ListaPersonas({
  titulo,
  personas,
}: {
  titulo: string;
  personas: Persona[];
}) {
  return (
    <div>
      <h4 className="mb-2 font-semibold">
        {titulo}{" "}
        <span className="text-muted-foreground font-normal tabular-nums">
          ({personas.length})
        </span>
      </h4>
      {personas.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nadie.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {personas.map((p) => (
            <li key={p.id} className="break-words">
              {p.nombre}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
