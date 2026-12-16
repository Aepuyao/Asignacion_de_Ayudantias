"use client";

import { Ban, Check, LoaderCircle } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import {
  GrillaHoraria,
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
  type Voto,
} from "@/lib/encuestas/votos";

interface Props {
  idEncuesta: string;
  bloques: Bloque[];
  bloqueados: string[];
  votos: Voto[];
  /** Respuestas en total, para mostrar "3 de 12". */
  respuestas: number;
}

/** Bloques que esperan confirmación porque ya tienen votos. */
interface Pendiente {
  ids: string[];
  alumnos: number;
}

const alumnos = (n: number) => (n === 1 ? "1 alumno" : `${n} alumnos`);

/**
 * Bloques de la encuesta para el ayudante (B02). Sin editar, muestra cuántos
 * alumnos pueden en cada bloque. En modo *Bloquear*, cada clic o arrastre
 * bloquea o desbloquea bloques y se guarda al instante; si falla, se deshace
 * con un aviso. Antes de bloquear bloques con votos, pide confirmar.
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

  const estado = useCallback(
    (b: Bloque): EstadoCelda => {
      if (bloqueados.has(b.id))
        return editando
          ? { texto: "Bloqueado" }
          : { tono: "atenuado", texto: "Bloqueado" };
      const n = cuenta.get(b.id) ?? 0;
      return {
        texto:
          respuestas === 0 ? undefined : n === 1 ? "1 puede" : `${n} pueden`,
      };
    },
    [bloqueados, cuenta, editando, respuestas],
  );

  const n = bloqueados.size;
  return (
    <section className="flex flex-col gap-4" aria-labelledby="bloques-titulo">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="bloques-titulo" className="text-lg font-bold">
            Bloques
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {editando
              ? "Haz clic en los bloques en que no puedes hacer ayudantía (o arrastra para marcar varios). Los alumnos no podrán votar por ellos. Cada cambio se guarda solo."
              : "Cuántos alumnos pueden en cada bloque. Bloquea los bloques en que no puedes hacer ayudantía para que no los voten."}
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
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <LeyendaGrilla
          items={
            editando
              ? [
                  { muestra: "disponible", texto: "Disponible" },
                  { muestra: "marcado", texto: "Bloqueado" },
                  { muestra: "libre", texto: "Bloque libre" },
                ]
              : [
                  { muestra: "normal", texto: "Disponible" },
                  { muestra: "atenuado", texto: "Bloqueado" },
                  { muestra: "libre", texto: "Bloque libre" },
                ]
          }
        />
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
