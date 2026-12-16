"use client";

import { Check, LoaderCircle, Trash2 } from "lucide-react";
import { cn } from "cn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import { Campo } from "@/components/campo";
import { Confirmar } from "@/components/confirmar";
import {
  GrillaHoraria,
  LeyendaCalor,
  LeyendaGrilla,
  type EstadoCelda,
  type MuestraLeyenda,
} from "@/components/grilla-horaria";
import type { Bloque } from "@/lib/asignaciones/datos";
import type { MapaEncuesta } from "@/lib/encuestas/datos";
import { borrarMiRespuesta, guardarRespuesta } from "@/lib/encuestas/respuesta";
import {
  errorNombreAlumno,
  LARGO_MAXIMO_NOMBRE_ALUMNO,
  normalizarNombre,
} from "@/lib/encuestas/validacion";
import { nivelCalor, textoConteo } from "@/lib/encuestas/votos";

interface Props {
  codigo: string;
  bloques: Bloque[];
  /** Bloques en que el ayudante no puede (B02): no se pueden marcar. */
  bloqueados: string[];
  /** Respuesta guardada desde este navegador (vacía si no ha respondido). */
  nombre: string;
  /**
   * Bloques marcados, sin los bloqueados: esos votos siguen en la base de
   * datos, pero el alumno no los puede cambiar y la base los conserva.
   */
  marcados: string[];
  /** Fecha formateada de la respuesta guardada, o null si no hay. */
  respondidaEn: string | null;
  /** Cuántos pueden en cada bloque, sin nombres (B03). */
  mapa: MapaEncuesta;
}

/**
 * "pendiente": hay cambios que no se pueden guardar todavía (falta el
 * nombre).
 */
type Guardado = "listo" | "guardando" | "pendiente" | "error";

/** Espera tras escribir el nombre antes de guardarlo. */
const ESPERA_NOMBRE = 800;

const ERROR_CONEXION =
  "No pudimos guardar tu último cambio. Revisa tu conexión e inténtalo de nuevo.";

/** Lo que se guarda, como texto, para saber si cambió algo. */
function clave(nombre: string, marcados: ReadonlySet<string>): string {
  return `${normalizarNombre(nombre)}|${[...marcados].sort().join(",")}`;
}

/**
 * Respuesta del alumno (B01): nombre y bloques marcados en la grilla. Cada
 * cambio se guarda solo, como la disponibilidad de los ayudantes: al marcar o
 * desmarcar un bloque, y al terminar de escribir el nombre. Sin nombre no se
 * guarda nada, pero lo marcado se mantiene y se guarda apenas lo escriba. Si
 * falla, lo marcado sigue en pantalla para volver a intentarlo.
 */
export function FormularioRespuesta({
  codigo,
  bloques,
  bloqueados,
  nombre: nombreGuardado,
  marcados: marcadosGuardados,
  respondidaEn: respondidaInicial,
  mapa,
}: Props) {
  const [vista, setVista] = useState<"respuesta" | "mapa">("respuesta");
  // Los bloqueados pueden cambiar en vivo (B03): lo marcado en ellos no se
  // muestra ni se envía; la base de datos conserva esos votos.
  const conjuntoBloqueados = useMemo(() => new Set(bloqueados), [bloqueados]);
  const bloqueadosActuales = useRef(conjuntoBloqueados);
  useEffect(() => {
    bloqueadosActuales.current = conjuntoBloqueados;
  }, [conjuntoBloqueados]);
  const [nombre, setNombre] = useState(nombreGuardado);
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(
    () => new Set(marcadosGuardados),
  );
  const [respondidaEn, setRespondidaEn] = useState(respondidaInicial);
  const [guardado, setGuardado] = useState<Guardado>("listo");
  const [errorNombre, setErrorNombre] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [borrada, setBorrada] = useState(false);

  // Estado más reciente, para que los guardados en cola lo lean al partir.
  // Se actualiza en cada cambio, junto con el estado.
  const actual = useRef({ nombre: nombreGuardado, marcados });
  // Lo último que quedó en la base de datos (null: no hay respuesta).
  const ultimoGuardado = useRef<string | null>(
    respondidaInicial
      ? clave(nombreGuardado, new Set(marcadosGuardados))
      : null,
  );
  // Un guardado a la vez: el primero crea la respuesta y deja la cookie con
  // el token; si fueran en paralelo, se crearían dos respuestas.
  const enCurso = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  /**
   * Guarda el estado más reciente. Si ya hay un guardado en curso, no hace
   * nada: al terminar, ese guardado revisa si algo cambió y vuelve a guardar.
   */
  const sincronizar = useCallback(async () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
    if (enCurso.current) return;

    for (;;) {
      const { nombre } = actual.current;
      const marcados = new Set(
        [...actual.current.marcados].filter(
          (id) => !bloqueadosActuales.current.has(id),
        ),
      );
      const enviada = clave(nombre, marcados);
      if (enviada === ultimoGuardado.current) {
        setGuardado("listo");
        return;
      }
      const eNombre = errorNombreAlumno(normalizarNombre(nombre));
      if (eNombre) {
        // Sin nombre y sin nada marcado no hay nada que guardar todavía.
        if (!nombre.trim() && marcados.size === 0 && !ultimoGuardado.current) {
          setGuardado("listo");
          return;
        }
        setErrorNombre(
          nombre.trim()
            ? eNombre
            : "Escribe tu nombre para guardar tus bloques.",
        );
        setGuardado("pendiente");
        return;
      }

      enCurso.current = true;
      setGuardado("guardando");
      setError(null);
      const r = await guardarRespuesta(codigo, nombre, [...marcados]).catch(
        () => ({ ok: false, error: ERROR_CONEXION }) as const,
      );
      enCurso.current = false;

      if (!r.ok) {
        if ("campo" in r && r.campo === "nombre") {
          setErrorNombre(r.error);
          setGuardado("pendiente");
        } else {
          setError(r.error);
          setGuardado("error");
        }
        return;
      }
      ultimoGuardado.current = enviada;
      setRespondidaEn(r.respondidaEn);
      setBorrada(false);
      // Vuelve al inicio: si algo cambió mientras se guardaba, lo guarda.
    }
  }, [codigo]);

  const programar = useCallback(
    (espera: number) => {
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => void sincronizar(), espera);
    },
    [sincronizar],
  );

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  const sinGuardar = guardado !== "listo";

  // Avisa antes de cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sinGuardar) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [sinGuardar]);

  const seleccionar = useCallback(
    (ids: string[], marcar: boolean) => {
      const nuevo = new Set(actual.current.marcados);
      for (const id of ids) {
        if (marcar) nuevo.add(id);
        else nuevo.delete(id);
      }
      actual.current = { ...actual.current, marcados: nuevo };
      setMarcados(nuevo);
      setBorrada(false);
      programar(0);
    },
    [programar],
  );

  async function borrar() {
    if (temporizador.current) clearTimeout(temporizador.current);
    const r = await borrarMiRespuesta(codigo).catch(
      () =>
        ({
          ok: false,
          error: "No pudimos borrar tu respuesta. Inténtalo de nuevo.",
        }) as const,
    );
    if (!r.ok) {
      setError(r.error);
      setGuardado("error");
      return;
    }
    const vacia = new Set<string>();
    actual.current = { nombre: "", marcados: vacia };
    ultimoGuardado.current = null;
    setNombre("");
    setMarcados(vacia);
    setRespondidaEn(null);
    setErrorNombre(undefined);
    setError(null);
    setGuardado("listo");
    setBorrada(true);
  }

  const estadoBloqueo = useEstadoBloqueo(bloqueados);

  const visibles = useMemo(
    () => new Set([...marcados].filter((id) => !conjuntoBloqueados.has(id))),
    [marcados, conjuntoBloqueados],
  );
  const n = visibles.size;
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-md">
        <Campo
          etiqueta="Tu nombre"
          name="nombre"
          required
          autoComplete="name"
          maxLength={LARGO_MAXIMO_NOMBRE_ALUMNO}
          value={nombre}
          onChange={(e) => {
            setNombre(e.target.value);
            actual.current = { ...actual.current, nombre: e.target.value };
            setErrorNombre(undefined);
            setBorrada(false);
            programar(ESPERA_NOMBRE);
          }}
          onBlur={() => {
            if (temporizador.current) void sincronizar();
          }}
          ayuda="Para que el ayudante sepa quién respondió."
          error={errorNombre}
        />
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="bloques-titulo">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="bloques-titulo" className="text-lg font-bold">
              {vista === "respuesta"
                ? "¿Cuándo puedes?"
                : "¿Cuándo pueden los demás?"}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {vista === "respuesta"
                ? "Haz clic en un bloque para marcarlo; con el mouse puedes arrastrar para marcar varios. Cada cambio se guarda solo."
                : "Cuántos alumnos pueden en cada bloque, contando las respuestas guardadas. No se muestran nombres."}
            </p>
          </div>
          <div
            role="group"
            aria-label="Qué mostrar"
            className="bg-muted flex rounded-lg p-1"
          >
            {(
              [
                ["respuesta", "Mi respuesta"],
                ["mapa", "Mapa de disponibilidad"],
              ] as const
            ).map(([id, texto]) => (
              <button
                key={id}
                type="button"
                aria-pressed={vista === id}
                onClick={() => setVista(id)}
                className={cn(
                  "focus-visible:outline-ring h-10 rounded-md px-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2",
                  vista === id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>
        {vista === "respuesta" ? (
          <>
            <GrillaHoraria
              bloques={bloques}
              titulo="Bloques en que puedes ir a ayudantía"
              estado={estadoBloqueo}
              seleccionados={visibles}
              onSeleccionar={seleccionar}
            />
            <LeyendaGrilla items={leyenda(bloqueados.length > 0, true)} />
          </>
        ) : (
          <MapaAlumno bloques={bloques} bloqueados={bloqueados} mapa={mapa} />
        )}
      </section>

      <div className="bg-background/95 sticky bottom-0 -mx-4 flex flex-col gap-3 border-t px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-5">
        {error && (
          <Aviso>
            {error}{" "}
            <button
              type="button"
              onClick={() => void sincronizar()}
              className="font-semibold underline underline-offset-4"
            >
              Reintentar
            </button>
          </Aviso>
        )}
        {borrada && <Aviso tipo="exito">Borramos tu respuesta.</Aviso>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm font-semibold tabular-nums">
            {n === 1 ? "1 bloque marcado" : `${n} bloques marcados`}
          </p>
          <EstadoGuardado guardado={guardado} respondidaEn={respondidaEn} />
          {/* No se borra mientras se guarda: el guardado volvería a crearla. */}
          {respondidaEn && guardado !== "guardando" && (
            <div className="ml-auto">
              <Confirmar
                disparador={
                  <>
                    <Trash2 aria-hidden />
                    Borrar mi respuesta
                  </>
                }
                titulo="¿Borrar tu respuesta?"
                descripcion="El ayudante dejará de verla. Puedes volver a responder mientras la encuesta esté abierta."
                confirmar="Borrar respuesta"
                confirmando="Borrando…"
                accion={borrar}
                campos={{}}
                variante="ghost"
                className="text-muted-foreground h-11 px-3 text-base"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EstadoGuardado({
  guardado,
  respondidaEn,
}: {
  guardado: Guardado;
  respondidaEn: string | null;
}) {
  return (
    <p
      role="status"
      className="text-muted-foreground flex items-center gap-1.5 text-sm"
    >
      {guardado === "guardando" ? (
        <>
          <LoaderCircle
            className="size-4 animate-spin motion-reduce:animate-none"
            aria-hidden
          />
          Guardando…
        </>
      ) : guardado === "pendiente" ? (
        "Sin guardar: falta tu nombre"
      ) : guardado === "error" ? (
        "Sin guardar"
      ) : respondidaEn ? (
        <>
          <Check className="text-primary size-4" aria-hidden />
          Guardada · {respondidaEn}
        </>
      ) : (
        "Escribe tu nombre y marca los bloques en que puedes"
      )}
    </p>
  );
}

const TEXTO_BLOQUEADO = "El ayudante no puede";

/** Los bloques bloqueados se ven deshabilitados y no se pueden marcar. */
function useEstadoBloqueo(bloqueados: string[]) {
  const conjunto = useMemo(() => new Set(bloqueados), [bloqueados]);
  return useCallback(
    (b: Bloque): EstadoCelda =>
      conjunto.has(b.id) ? { deshabilitada: true, texto: TEXTO_BLOQUEADO } : {},
    [conjunto],
  );
}

function leyenda(
  hayBloqueados: boolean,
  editable: boolean,
): { muestra: MuestraLeyenda; texto: string }[] {
  return [
    {
      muestra: editable ? "disponible" : "normal",
      texto: editable ? "Sin marcar" : "No puedo",
    },
    { muestra: "marcado", texto: "Puedo" },
    ...(hayBloqueados
      ? [{ muestra: "atenuado" as const, texto: TEXTO_BLOQUEADO }]
      : []),
    { muestra: "libre", texto: "Bloque libre" },
  ];
}

/** Respuesta de solo lectura, para cuando la encuesta está cerrada. */
export function VistaRespuesta({
  bloques,
  bloqueados,
  marcados,
}: {
  bloques: Bloque[];
  bloqueados: string[];
  marcados: string[];
}) {
  const estado = useEstadoBloqueo(bloqueados);
  const seleccionados = useMemo(() => new Set(marcados), [marcados]);
  return (
    <>
      <GrillaHoraria
        bloques={bloques}
        titulo="Tu respuesta"
        estado={estado}
        seleccionados={seleccionados}
      />
      <LeyendaGrilla items={leyenda(bloqueados.length > 0, false)} />
    </>
  );
}

/** Mapa de calor para el alumno: cantidades, nunca nombres (B03). */
function MapaAlumno({
  bloques,
  bloqueados,
  mapa,
}: {
  bloques: Bloque[];
  bloqueados: string[];
  mapa: MapaEncuesta;
}) {
  const conjunto = useMemo(() => new Set(bloqueados), [bloqueados]);
  const estado = useCallback(
    (b: Bloque): EstadoCelda => {
      if (conjunto.has(b.id))
        return { deshabilitada: true, texto: TEXTO_BLOQUEADO };
      if (mapa.total === 0) return {};
      const n = mapa.conteos[b.id] ?? 0;
      const nivel = nivelCalor(n, mapa.total);
      return {
        texto: textoConteo(n, mapa.total),
        calor: nivel === 0 ? undefined : nivel,
      };
    },
    [conjunto, mapa],
  );
  return (
    <>
      {mapa.total === 0 && (
        <p className="text-muted-foreground text-sm">
          Aún no hay respuestas guardadas.
        </p>
      )}
      <GrillaHoraria
        bloques={bloques}
        titulo="Mapa de disponibilidad de los alumnos"
        estado={estado}
      />
      <div className="flex flex-col gap-2">
        {mapa.total > 0 && <LeyendaCalor />}
        <LeyendaGrilla
          items={[
            ...(bloqueados.length > 0
              ? [{ muestra: "atenuado" as const, texto: TEXTO_BLOQUEADO }]
              : []),
            { muestra: "libre", texto: "Bloque libre" },
          ]}
        />
      </div>
    </>
  );
}
