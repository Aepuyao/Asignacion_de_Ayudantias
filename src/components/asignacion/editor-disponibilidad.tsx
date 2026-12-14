"use client";

import { Bell, Check, LoaderCircle, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { cn } from "cn";
import { Aviso } from "@/components/aviso";
import {
  GrillaHoraria,
  LeyendaGrilla,
  type EstadoCelda,
  type MuestraLeyenda,
} from "@/components/grilla-horaria";
import { Button } from "@/components/ui/button";
import type { EstadoPostulante } from "@/lib/asignacion/en-linea";
import type { Bloque } from "@/lib/asignaciones/datos";
import type { ResumenBloque } from "@/lib/disponibilidad/datos";
import { marcarAvisoLeido, marcarBloques } from "@/lib/disponibilidad/acciones";

/** Aviso con la fecha ya formateada en el servidor. */
export interface AvisoVista {
  id: string;
  bloques: string[];
  fecha: string;
  leido: boolean;
  /** Lo pidió el encargado o el sistema, para completar la asignación. */
  origen: "encargado" | "sistema";
}

interface Props {
  idAsignacion: string;
  bloques: Bloque[];
  marcados: string[];
  resumenPorBloque: Record<string, ResumenBloque>;
  /** Bloques en que quedó elegido (solo después de generar). */
  elegidos: string[];
  /** Cuántas ayudantías se le pueden asignar; null si no se pudo calcular. */
  estado: EstadoPostulante | null;
  avisos: AvisoVista[];
}

type Guardado = "listo" | "guardando" | "error";

const TEXTO_PROPUESTO = "Podría hacer ayudantía aquí si se necesita";

const ayudantias = (n: number) => (n === 1 ? "ayudantía" : "ayudantías");

/**
 * Disponibilidad del postulante (T09, T21): marca bloques en la grilla y cada
 * cambio se guarda solo y recalcula la asignación en línea. Muestra cuántas
 * ayudantías se le pueden asignar (sin decir en qué horarios, porque todavía
 * pueden cambiar), destaca los bloques que le darían más y los que necesitan
 * ayudantes, y deja marcar bloques sin horario. Nunca bloquea: si no se le
 * puede asignar todo, solo se le explica qué puede hacer.
 */
export function EditorDisponibilidad({
  idAsignacion,
  bloques,
  marcados: iniciales,
  resumenPorBloque,
  elegidos,
  estado: estadoInicial,
  avisos: avisosIniciales,
}: Props) {
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(
    () => new Set(iniciales),
  );
  const [estado, setEstado] = useState(estadoInicial);
  const [guardado, setGuardado] = useState<Guardado>("listo");
  const [error, setError] = useState<string | null>(null);
  const [cambios, setCambios] = useState(0);
  const [leidos, setLeidos] = useState<ReadonlySet<string>>(
    () => new Set(avisosIniciales.filter((a) => a.leido).map((a) => a.id)),
  );
  const [avisoAbierto, setAvisoAbierto] = useState<string | null>(null);
  // Los cambios se guardan en orden, uno tras otro.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const pendientes = useRef(0);

  const aplicar = useCallback((ids: string[], marcar: boolean) => {
    setMarcados((anterior) => {
      const nuevo = new Set(anterior);
      for (const id of ids) {
        if (marcar) nuevo.add(id);
        else nuevo.delete(id);
      }
      return nuevo;
    });
  }, []);

  const seleccionar = useCallback(
    (ids: string[], marcar: boolean) => {
      aplicar(ids, marcar);
      // Un aviso del sistema se oculta al marcar uno de sus bloques: también
      // deja de estar abierto, para que no vuelva destacado si se desmarca.
      if (marcar)
        setAvisoAbierto((id) =>
          avisosIniciales.some(
            (a) =>
              a.id === id &&
              a.origen === "sistema" &&
              a.bloques.some((b) => ids.includes(b)),
          )
            ? null
            : id,
        );
      setError(null);
      setGuardado("guardando");
      setCambios((n) => n + 1);
      pendientes.current++;
      cola.current = cola.current.then(async () => {
        const r = await marcarBloques(idAsignacion, ids, marcar).catch(
          () =>
            ({
              ok: false,
              error: "No se pudo guardar el último cambio. Revisa tu conexión.",
            }) as const,
        );
        pendientes.current--;
        if (!r.ok) {
          aplicar(ids, !marcar);
          setError(r.error);
          setGuardado("error");
          return;
        }
        if (r.estado) setEstado(r.estado);
        if (pendientes.current === 0)
          setGuardado((g) => (g === "error" ? g : "listo"));
      });
    },
    [aplicar, avisosIniciales, idAsignacion],
  );

  // Basta con marcar uno de los bloques de un aviso del sistema: desde ahí
  // ya no se muestra (al recalcular, el servidor lo retira o lo actualiza).
  const avisos = avisosIniciales
    .filter(
      (a) => a.origen !== "sistema" || !a.bloques.some((b) => marcados.has(b)),
    )
    .map((a) => ({ ...a, leido: leidos.has(a.id) }));

  function abrirAviso(aviso: AvisoVista) {
    setAvisoAbierto(aviso.id);
    if (aviso.leido) return;
    setLeidos((anterior) => new Set(anterior).add(aviso.id));
    // Si falla, el aviso vuelve a aparecer como nuevo la próxima vez.
    void marcarAvisoLeido(aviso.id).catch(() => undefined);
  }

  const hayHorarios = bloques.some((b) => resumenPorBloque[b.id]);
  const abierto = avisos.find((a) => a.id === avisoAbierto) ?? null;
  const pedidos = new Set(abierto?.bloques ?? []);
  const faltaAsignar = estado ? estado.asignables < estado.maximo : false;
  const ayudan = new Set(
    faltaAsignar
      ? (estado?.bloquesQueAyudan ?? []).filter((b) => !marcados.has(b))
      : [],
  );
  const conFalta = new Set(estado?.bloquesConFalta ?? []);
  const hayPropuestos = bloques.some((b) => !resumenPorBloque[b.id]);

  const estadoCelda = (b: Bloque): EstadoCelda => {
    const r = resumenPorBloque[b.id];
    const resaltada = pedidos.has(b.id) || elegidos.includes(b.id);
    if (!r)
      return {
        tono: "propuesto",
        texto: marcados.has(b.id) ? "Si se necesita" : "Sin horario",
        resaltada,
      };
    if (elegidos.includes(b.id)) return { texto: "Elegido", resaltada };
    const cupos = `${r.cupos} ${r.cupos === 1 ? "cupo" : "cupos"}`;
    if (ayudan.has(b.id))
      return { tono: "exito", texto: "Te sumaría una ayudantía", resaltada };
    if (conFalta.has(b.id))
      return { tono: "aviso", texto: `Faltan ayudantes · ${cupos}`, resaltada };
    return { texto: cupos, resaltada };
  };

  const leyenda: { muestra: MuestraLeyenda; texto: string }[] = [
    { muestra: "disponible", texto: "Con horarios" },
    { muestra: "marcado", texto: "Marcado" },
  ];
  if (ayudan.size > 0)
    leyenda.push({ muestra: "exito", texto: "Te sumaría una ayudantía" });
  if (conFalta.size > 0)
    leyenda.push({ muestra: "aviso", texto: "Faltan ayudantes" });
  if (elegidos.length > 0)
    leyenda.push({ muestra: "elegido", texto: "Elegido" });
  if (hayPropuestos)
    leyenda.push({
      muestra: "propuesto",
      texto: `Sin horario: ${TEXTO_PROPUESTO.toLowerCase()}`,
    });
  leyenda.push({ muestra: "libre", texto: "Bloque libre" });

  const n = marcados.size;
  const nuevos = avisos.filter((a) => !a.leido).length;
  return (
    <div className="flex flex-col gap-4">
      {avisos.length > 0 && (
        <section
          aria-labelledby="avisos-titulo"
          className="bg-card flex flex-col gap-3 rounded-xl border p-4 sm:p-5"
        >
          <h2
            id="avisos-titulo"
            className="font-heading flex items-center gap-2 text-lg font-semibold"
          >
            <Bell className="size-5" aria-hidden />
            Avisos
            {nuevos > 0 && (
              <span className="bg-warning text-warning-foreground rounded-full px-2 py-0.5 text-xs font-semibold">
                {nuevos === 1 ? "1 nuevo" : `${nuevos} nuevos`}
              </span>
            )}
          </h2>
          <ul className="flex flex-col gap-2">
            {avisos.map((a) => (
              <li
                key={a.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2",
                  !a.leido && "border-warning/70 bg-warning/10",
                )}
              >
                <p className="text-sm">
                  {!a.leido && <span className="font-semibold">Nuevo · </span>}
                  {a.origen === "sistema" ? (
                    <>
                      Para completar la asignación faltan ayudantes. Si marcas{" "}
                      {a.bloques.length === 1
                        ? "este bloque"
                        : `cualquiera de estos ${a.bloques.length} bloques`}
                      , se cubre un cupo más.{" "}
                    </>
                  ) : (
                    <>
                      El encargado te pide revisar{" "}
                      {a.bloques.length === 1
                        ? "1 bloque"
                        : `${a.bloques.length} bloques`}{" "}
                      en que se necesitan ayudantes.{" "}
                    </>
                  )}
                  <span className="text-muted-foreground">{a.fecha}</span>
                </p>
                <Button
                  type="button"
                  variant={a.id === avisoAbierto ? "default" : "outline"}
                  aria-pressed={a.id === avisoAbierto}
                  onClick={() =>
                    a.id === avisoAbierto
                      ? setAvisoAbierto(null)
                      : abrirAviso(a)
                  }
                >
                  {a.id === avisoAbierto ? "Ocultar bloques" : "Ver bloques"}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!hayHorarios ? (
        <div className="bg-card text-muted-foreground rounded-xl border p-6">
          El encargado todavía no define horarios. Puedes marcar desde ya los
          bloques en que podrías hacer ayudantía: cuando cree horarios en ellos,
          quedarás disponible.
        </div>
      ) : (
        estado && (
          <Indicador
            estado={estado}
            sugeridos={ayudan.size}
            actualizando={guardado === "guardando"}
          />
        )
      )}

      <LeyendaGrilla items={leyenda} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="font-semibold">
          {n}{" "}
          <span className="text-muted-foreground font-normal">
            {n === 1 ? "bloque marcado" : "bloques marcados"}
          </span>
        </p>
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
          ) : guardado === "listo" && cambios > 0 ? (
            <>
              <Check className="text-primary size-4" aria-hidden />
              Cambios guardados
            </>
          ) : null}
        </p>
      </div>
      {error && <Aviso>{error}</Aviso>}
      {abierto && (
        <Aviso tipo="aviso" className="flex items-center justify-between gap-3">
          <span>
            {abierto.origen === "sistema"
              ? "Los bloques que ayudan a completar la asignación están destacados con un contorno."
              : "Los bloques que pidió el encargado están destacados con un contorno."}
          </span>
          <button
            type="button"
            onClick={() => setAvisoAbierto(null)}
            aria-label="Dejar de destacar los bloques del aviso"
            className="hover:bg-warning/20 focus-visible:outline-ring rounded p-1 focus-visible:outline-3"
          >
            <X className="size-4" aria-hidden />
          </button>
        </Aviso>
      )}
      <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
        <GrillaHoraria
          titulo="Mi disponibilidad"
          bloques={bloques}
          seleccionados={marcados}
          onSeleccionar={seleccionar}
          estado={estadoCelda}
        />
      </div>
      {hayPropuestos && (
        <p className="text-muted-foreground text-sm">
          Los bloques con borde punteado no tienen horario. Si marcas uno, el
          encargado sabrá que {TEXTO_PROPUESTO.toLowerCase()}.
        </p>
      )}
    </div>
  );
}

/** "Te podemos asignar X de Y ayudantías", con qué hacer si faltan. */
function Indicador({
  estado,
  sugeridos,
  actualizando,
}: {
  estado: EstadoPostulante;
  sugeridos: number;
  actualizando: boolean;
}) {
  const { asignables: x, maximo: y } = estado;
  const completo = x >= y;
  return (
    <section
      aria-live="polite"
      aria-busy={actualizando}
      className={cn(
        "flex flex-col gap-1 rounded-xl border p-4 sm:p-5",
        completo ? "border-primary/40 bg-primary/10" : "bg-card",
      )}
    >
      <p className="font-heading text-lg font-semibold">
        Te podemos asignar {x} de {y} {ayudantias(y)}
      </p>
      <p className="text-muted-foreground text-sm">
        {completo
          ? "Con lo que marcaste ya podemos darte todas tus ayudantías. Los horarios se confirman cuando el encargado cierre la asignación; puedes seguir marcando bloques."
          : sugeridos > 0
            ? `Con lo que marcaste no alcanza para ${y === 1 ? "tu ayudantía" : `tus ${y} ayudantías`}. Los bloques destacados en verde todavía tienen espacio para ti: marca alguno y te podremos asignar más.`
            : "Por ahora los horarios que calzan con tu disponibilidad ya están cubiertos. Puedes marcar más bloques, incluso sin horario; el encargado te avisará si te necesita."}
      </p>
    </section>
  );
}
