"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { aplicarPlan, type ResultadoAplicar } from "@/lib/propuestas/acciones";
import type {
  AyudanteVista,
  PlanVista,
  ReporteVista,
} from "@/lib/propuestas/vista";

/** Vuelve a calcular el reporte con los datos actuales. */
export function ActualizarReporte() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pendiente}
      onClick={() => iniciar(() => router.refresh())}
      className="h-10 px-4"
    >
      <RefreshCw
        aria-hidden
        className={pendiente ? "animate-spin motion-reduce:animate-none" : ""}
      />
      {pendiente ? "Actualizando…" : "Actualizar reporte"}
    </Button>
  );
}

/** Ayudantes que se muestran antes de "Ver todos". */
const AYUDANTES_VISIBLES = 8;

/** Aplica un plan; mientras corre, ningún otro se puede aplicar. */
type Aplicar = (
  p: PlanVista,
  alTerminar: (r: ResultadoAplicar) => void,
) => void;

/**
 * Reporte para completar la asignación (T26), en tres secciones:
 * diagnóstico, planes con horarios predefinidos y planes con bloques que
 * propusieron los ayudantes (solos o mixtos). Cada plan se aplica completo
 * con un clic; después la página se recalcula con el reporte actualizado.
 */
export function ReporteAsignacion({
  idAsignacion,
  reporte,
}: {
  idAsignacion: string;
  reporte: ReporteVista;
}) {
  const [ocupado, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);
  // `ocupado` cambia recién en el próximo render; esto frena un doble clic.
  const enVuelo = useRef(false);

  const aplicar: Aplicar = (p, alTerminar) => {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setEnCurso(p.clave);
    iniciar(async () => {
      const r = await aplicarPlan(idAsignacion, p.accion).catch(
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

  const comun = { ocupado, enCurso, aplicar };
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {reporte.completo ? (
          <Aviso tipo="exito">{reporte.resumen}</Aviso>
        ) : (
          <p>{reporte.resumen}</p>
        )}
        {reporte.avisos && (
          <p className="text-muted-foreground text-sm">{reporte.avisos}</p>
        )}
      </div>

      {!reporte.completo && (
        <>
          <Seccion numero={1} titulo="Diagnóstico">
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Horarios sin cubrir</h4>
              <ul className="flex flex-col gap-2">
                {reporte.sinCubrir.map((h) => (
                  <li
                    key={h.idHorario}
                    className="border-warning/70 flex flex-col gap-1 rounded-lg border p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="font-medium">{h.titulo}</span>
                      <span className="bg-warning/20 border-warning/70 rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap">
                        {h.faltan === 1 ? "Falta 1" : `Faltan ${h.faltan}`}
                      </span>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {h.diagnostico}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
            <Ayudantes ayudantes={reporte.incompletos} />
          </Seccion>

          <Seccion numero={2} titulo="Planes con horarios predefinidos">
            <p className="text-muted-foreground text-sm">
              Trasladan cupos entre tus horarios.
            </p>
            <Planes
              planes={reporte.predefinidos}
              vacio="No hay forma de mejorar la cobertura moviendo cupos entre tus horarios."
              {...comun}
            />
          </Seccion>

          <Seccion
            numero={3}
            titulo="Planes con horarios propuestos por los ayudantes"
          >
            <p className="text-muted-foreground text-sm">
              Crean horarios nuevos en bloques que marcaron los ayudantes y que
              hoy no tienen horario.
            </p>
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Solo bloques propuestos</h4>
              <Planes
                planes={reporte.propuestos}
                vacio="Ningún bloque propuesto mejora la cobertura."
                {...comun}
              />
            </div>
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">
                Mixtos: horarios predefinidos y bloques propuestos
              </h4>
              <Planes
                planes={reporte.mixtos}
                vacio="No hay planes que combinen ambos."
                {...comun}
              />
            </div>
          </Seccion>
        </>
      )}
    </div>
  );
}

function Seccion({
  numero,
  titulo,
  children,
}: {
  numero: number;
  titulo: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
    >
      <h3 id={id} className="text-base font-bold">
        <span className="text-muted-foreground">{numero}. </span>
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function Ayudantes({ ayudantes }: { ayudantes: AyudanteVista[] }) {
  const [todos, setTodos] = useState(false);
  if (ayudantes.length === 0)
    return (
      <p className="text-muted-foreground text-sm">
        Todos los ayudantes tienen su máximo de ayudantías.
      </p>
    );
  const visibles = todos ? ayudantes : ayudantes.slice(0, AYUDANTES_VISIBLES);
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">
        Ayudantes con menos ayudantías que su máximo ({ayudantes.length})
      </h4>
      <ul className="divide-y rounded-lg border">
        {visibles.map((a) => (
          <li
            key={a.idSeleccion}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2"
          >
            <span className="min-w-0 truncate">{a.nombre}</span>
            <span className="text-muted-foreground text-sm">{a.detalle}</span>
          </li>
        ))}
      </ul>
      {ayudantes.length > AYUDANTES_VISIBLES && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={todos}
          onClick={() => setTodos((v) => !v)}
          className="h-10 w-fit"
        >
          {todos ? "Ver menos" : `Ver los ${ayudantes.length}`}
        </Button>
      )}
    </div>
  );
}

function Planes({
  planes,
  vacio,
  ...comun
}: {
  planes: PlanVista[];
  vacio: string;
  ocupado: boolean;
  enCurso: string | null;
  aplicar: Aplicar;
}) {
  if (planes.length === 0)
    return <p className="text-muted-foreground text-sm">{vacio}</p>;
  return (
    <ul className="grid gap-3 xl:grid-cols-2">
      {planes.map((p) => (
        <Plan key={p.clave} plan={p} {...comun} />
      ))}
    </ul>
  );
}

function Plan({
  plan,
  ocupado,
  enCurso,
  aplicar,
}: {
  plan: PlanVista;
  ocupado: boolean;
  enCurso: string | null;
  aplicar: Aplicar;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idTitulo = useId();

  function aplicarPlan() {
    setError(null);
    aplicar(plan, (r) => {
      if (r.ok) setConfirmar(false);
      else setError(r.error);
    });
  }

  return (
    <li
      aria-labelledby={idTitulo}
      className="flex flex-col gap-3 rounded-lg border p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h5 id={idTitulo} className="font-semibold">
          {plan.titulo}
        </h5>
        {plan.faltan === 0 ? (
          <span className="border-primary/40 bg-primary/10 rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap">
            Completa la asignación
          </span>
        ) : (
          <span className="bg-warning/20 border-warning/70 rounded-md border px-2 py-0.5 text-sm font-semibold whitespace-nowrap">
            Parcial: {plan.faltan === 1 ? "falta 1" : `faltan ${plan.faltan}`}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Traslados</span>
        <ul className="list-disc pl-5 text-sm">
          {plan.traslados.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </div>
      {plan.movimientos.length > 0 && (
        <details className="text-sm">
          <summary className="focus-visible:outline-ring w-fit cursor-pointer rounded font-medium focus-visible:outline-3">
            {plan.movimientos.length === 1
              ? "1 persona se mueve"
              : `${plan.movimientos.length} personas se mueven`}
          </summary>
          <ul className="text-muted-foreground mt-1 list-disc pl-5">
            {plan.movimientos.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </details>
      )}
      <span className="text-primary text-sm font-semibold">
        {plan.cobertura}
      </span>
      {error && !confirmar && <Aviso>{error}</Aviso>}
      <Button
        type="button"
        disabled={ocupado}
        onClick={() => {
          setError(null);
          setConfirmar(true);
        }}
        className="h-10 w-full px-4 sm:w-fit"
      >
        {enCurso === plan.clave ? "Aplicando…" : "Aplicar este plan"}
      </Button>

      <AlertDialog
        open={confirmar}
        onOpenChange={(abierto) => !abierto && !ocupado && setConfirmar(false)}
      >
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold">
              ¿Aplicar el {plan.titulo.toLowerCase()}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              Se harán todos los traslados de cupos a la vez y la asignación se
              recalculará. {plan.cobertura}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc pl-5 text-sm">
            {plan.traslados.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
          {error && <Aviso>{error}</Aviso>}
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={ocupado}
              className="h-11 px-4 text-base"
            >
              Cancelar
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={ocupado}
              onClick={aplicarPlan}
              className="h-11 px-4 text-base"
            >
              {ocupado ? "Aplicando…" : "Aplicar plan"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
