"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Aviso } from "@/components/aviso";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  aplicarPropuesta,
  type OpcionesAplicar,
  type ResultadoAplicar,
} from "@/lib/propuestas/acciones";
import type {
  PropuestaVista,
  ReporteVista,
  TarjetaVista,
} from "@/lib/propuestas/vista";

/** Propuestas que se muestran antes de "Ver más". */
const VISIBLES = 3;

const ETIQUETA: Record<PropuestaVista["tipo"], string> = {
  traspasar: "Traspasar cupo",
  bloquePropuesto: "Bloque propuesto",
  fueraDeDisponibilidad: "Fuera de disponibilidad",
  avisar: "Avisar",
  bajarCupo: "Bajar cupo",
};

/** Aplica una propuesta; mientras corre, ninguna otra se puede aplicar. */
type Aplicar = (
  p: PropuestaVista,
  opciones: OpcionesAplicar | undefined,
  alTerminar: (r: ResultadoAplicar) => void,
) => void;

/**
 * Reporte para completar la asignación (T23): una tarjeta por horario sin
 * cubrir, con su diagnóstico y las propuestas verificadas. Se aplica una por
 * vez en todo el reporte (cada propuesta supone la asignación actual);
 * después la página se recalcula.
 */
export function ReportePropuestas({
  idAsignacion,
  reporte,
  plazo,
}: {
  idAsignacion: string;
  reporte: ReporteVista;
  /** Plazo actual en formato de datetime-local, o "" si no hay. */
  plazo: string;
}) {
  const [ocupado, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);
  // `ocupado` cambia recién en el próximo render; esto frena un doble clic.
  const enVuelo = useRef(false);

  const aplicar: Aplicar = (p, opciones, alTerminar) => {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setEnCurso(p.clave);
    iniciar(async () => {
      const r = await aplicarPropuesta(idAsignacion, p.accion, opciones).catch(
        (): ResultadoAplicar => ({
          ok: false,
          error: "No se pudo aplicar. Revisa tu conexión.",
        }),
      );
      enVuelo.current = false;
      setEnCurso(null);
      alTerminar(r);
    });
  };

  if (reporte.completo) return <Aviso tipo="exito">{reporte.resumen}</Aviso>;

  return (
    <section aria-labelledby="completar-titulo" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="completar-titulo" className="text-lg font-bold">
          Completar la asignación
        </h2>
        <p className="text-muted-foreground text-sm">{reporte.resumen}</p>
      </div>
      <ul className="flex flex-col gap-4">
        {reporte.tarjetas.map((t) => (
          <Tarjeta
            key={t.idHorario}
            tarjeta={t}
            plazo={plazo}
            ocupado={ocupado}
            enCurso={enCurso}
            aplicar={aplicar}
          />
        ))}
      </ul>
    </section>
  );
}

function Tarjeta({
  tarjeta,
  plazo,
  ocupado,
  enCurso,
  aplicar: aplicarEnReporte,
}: {
  tarjeta: TarjetaVista;
  plazo: string;
  /** Hay una propuesta aplicándose, en esta tarjeta o en otra. */
  ocupado: boolean;
  enCurso: string | null;
  aplicar: Aplicar;
}) {
  const [todas, setTodas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<PropuestaVista | null>(null);
  const [avisar, setAvisar] = useState<PropuestaVista | null>(null);
  const idTitulo = useId();

  const visibles = todas
    ? tarjeta.propuestas
    : tarjeta.propuestas.slice(0, VISIBLES);
  const ocultas = tarjeta.propuestas.length - visibles.length;

  function aplicar(p: PropuestaVista, opciones?: OpcionesAplicar) {
    setError(null);
    aplicarEnReporte(p, opciones, (r) => {
      if (!r.ok) setError(r.error);
      else {
        setConfirmar(null);
        setAvisar(null);
      }
    });
  }

  function elegir(p: PropuestaVista) {
    if (p.tipo === "bajarCupo") setConfirmar(p);
    else if (p.tipo === "avisar") setAvisar(p);
    else aplicar(p);
  }

  return (
    <li
      aria-labelledby={idTitulo}
      className="bg-card border-warning/70 flex flex-col gap-3 rounded-xl border p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={idTitulo} className="font-semibold">
          {tarjeta.titulo}
        </h3>
        <span className="bg-warning/20 border-warning/70 rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap">
          {tarjeta.faltan === 1 ? "Falta 1" : `Faltan ${tarjeta.faltan}`}
        </span>
      </div>
      <p className="text-sm">{tarjeta.diagnostico}</p>
      {error && <Aviso>{error}</Aviso>}

      <ol className="flex flex-col gap-2">
        {visibles.map((p) => (
          <li
            key={p.clave}
            className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                {ETIQUETA[p.tipo]}
              </span>
              <span className="font-medium">{p.titulo}</span>
              {p.detalle.length > 0 && (
                <ul className="text-muted-foreground list-disc pl-5 text-sm">
                  {p.detalle.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
              {p.cobertura && (
                <span className="text-primary text-sm font-semibold">
                  {p.cobertura}
                </span>
              )}
            </div>
            <Button
              type="button"
              variant={p.tipo === "bajarCupo" ? "outline" : "default"}
              disabled={ocupado}
              onClick={() => elegir(p)}
              className="h-10 shrink-0 px-4"
            >
              {enCurso === p.clave
                ? "Aplicando…"
                : p.tipo === "avisar"
                  ? "Avisar…"
                  : p.tipo === "bajarCupo"
                    ? "Bajar cupo…"
                    : "Aplicar"}
            </Button>
          </li>
        ))}
      </ol>
      {(ocultas > 0 || todas) && tarjeta.propuestas.length > VISIBLES && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={todas}
          onClick={() => setTodas((v) => !v)}
          className="h-10 w-fit"
        >
          {todas ? "Ver menos" : `Ver ${ocultas} más`}
        </Button>
      )}

      <AlertDialog
        open={confirmar !== null}
        onOpenChange={(abierto) => !abierto && setConfirmar(null)}
      >
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold">
              ¿Bajar el cupo de {tarjeta.titulo}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              El horario quedará con un ayudante menos. La asignación queda
              completa en el papel, pero nadie cubrirá ese cupo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <Aviso>{error}</Aviso>}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4 text-base">
              Cancelar
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={ocupado}
              onClick={() => confirmar && aplicar(confirmar)}
              className="bg-destructive hover:bg-destructive/85 h-11 px-4 text-base text-white"
            >
              {ocupado ? "Bajando…" : "Bajar cupo"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Se monta de nuevo en cada apertura: parte sin marcar y con el plazo
          actual, aunque otra tarjeta lo haya cambiado. */}
      <DialogoAvisar
        key={avisar?.clave ?? "cerrado"}
        propuesta={avisar}
        plazo={plazo}
        pendiente={ocupado}
        error={error}
        onCerrar={() => setAvisar(null)}
        onAvisar={(p, opciones) => aplicar(p, opciones)}
      />
    </li>
  );
}

function DialogoAvisar({
  propuesta,
  plazo,
  pendiente,
  error,
  onCerrar,
  onAvisar,
}: {
  propuesta: PropuestaVista | null;
  plazo: string;
  pendiente: boolean;
  error: string | null;
  onCerrar: () => void;
  onAvisar: (p: PropuestaVista, opciones: OpcionesAplicar) => void;
}) {
  const [cambiar, setCambiar] = useState(false);
  const [valor, setValor] = useState(plazo);
  const idPlazo = useId();

  return (
    <Dialog
      open={propuesta !== null}
      onOpenChange={(abierto) => !abierto && onCerrar()}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{propuesta?.titulo}</DialogTitle>
          <DialogDescription>
            Cada persona verá un aviso en la aplicación con los bloques que le
            pides revisar.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc pl-5 text-sm">
          {propuesta?.detalle.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!propuesta) return;
            onAvisar(
              propuesta,
              // El servidor lee la fecha en hora de Chile.
              cambiar ? { plazo: { valor } } : {},
            );
          }}
        >
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={cambiar}
              onChange={(e) => setCambiar(e.target.checked)}
              className="accent-primary size-4"
            />
            Cambiar el plazo para marcar disponibilidad
          </label>
          {cambiar && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={idPlazo}>Nuevo plazo</Label>
              <Input
                id={idPlazo}
                type="datetime-local"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="h-11"
              />
              <p className="text-muted-foreground text-xs">
                Déjalo vacío para quitar el plazo. Es informativo: no impide
                seguir marcando.
              </p>
            </div>
          )}
          {error && <Aviso>{error}</Aviso>}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCerrar}
              className="h-11 px-4"
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pendiente} className="h-11 px-4">
              {pendiente ? "Enviando…" : "Enviar avisos"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
