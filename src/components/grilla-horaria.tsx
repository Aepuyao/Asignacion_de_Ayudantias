"use client";

import { Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import {
  armarGrilla,
  bloquesEnRectangulo,
  moverFoco,
  NOMBRE_DIA,
  NOMBRE_DIA_CORTO,
  primeraCelda,
  rangoHoras,
  type BloqueGrilla,
  type Direccion,
  type Grilla,
  type Posicion,
} from "@/lib/grilla";

/**
 * "propuesto": bloque sin horario que igual se puede marcar (el postulante
 * podría hacer ayudantía ahí si se necesita); se dibuja con borde punteado.
 */
export type TonoCelda = "normal" | "atenuado" | "exito" | "aviso" | "propuesto";

export interface EstadoCelda {
  tono?: TonoCelda;
  /** Texto corto dentro de la celda, por ejemplo "2 horarios". */
  texto?: string;
  /** No se puede marcar ni activar (por ejemplo, un bloque sin horarios). */
  deshabilitada?: boolean;
  /** Destacada con un contorno, por ejemplo el bloque que se está editando. */
  resaltada?: boolean;
  /** Mapa de calor (B03): de 1 (pocos votos) a 4 (casi todos). */
  calor?: 1 | 2 | 3 | 4;
}

/**
 * Colores del mapa de calor. El texto tiene contraste de al menos 4,5:1 en
 * los dos temas: en el nivel 3 el texto es oscuro también en tema oscuro.
 */
const CLASES_CALOR: Record<1 | 2 | 3 | 4, string> = {
  1: "bg-primary/15 border-primary/30 border",
  2: "bg-primary/40 border-primary/50 border",
  3: "bg-primary/70 dark:text-primary-foreground border-primary/70 border",
  4: "bg-primary text-primary-foreground border-primary border",
};

interface GrillaHorariaProps<B extends BloqueGrilla> {
  bloques: readonly B[];
  /** Nombre accesible de la grilla. */
  titulo: string;
  /** Días a mostrar (1 = lunes). Por defecto, de lunes a viernes. */
  dias?: readonly number[];
  /** Estado visual de cada bloque. */
  estado?: (bloque: B) => EstadoCelda;
  /** Bloques marcados (modo selección). */
  seleccionados?: ReadonlySet<string>;
  /**
   * Modo selección: se llama al soltar un clic o un arrastre con los bloques
   * que cambian y si quedan marcados o desmarcados.
   */
  onSeleccionar?: (ids: string[], marcar: boolean) => void;
  /** Modo activación: clic en un bloque (por ejemplo, para editarlo). */
  onActivar?: (bloque: B) => void;
}

interface Arrastre {
  inicio: Posicion;
  actual: Posicion;
  marcar: boolean;
}

const VACIO: ReadonlySet<string> = new Set();

/**
 * Grilla semanal de bloques (T08). Tiene tres modos:
 *
 * - Selección (`onSeleccionar`): clic marca o desmarca; con mouse, arrastrar
 *   marca o desmarca todo el rectángulo. En pantallas táctiles se marca con
 *   toques, para no bloquear el desplazamiento de la página.
 * - Activación (`onActivar`): cada bloque es un botón.
 * - Solo lectura: sin ninguno de los dos.
 *
 * En pantallas angostas muestra un día a la vez. Con teclado, las flechas
 * mueven el foco y Enter o Espacio marcan.
 */
export function GrillaHoraria<B extends BloqueGrilla>({
  bloques,
  titulo,
  dias,
  estado,
  seleccionados = VACIO,
  onSeleccionar,
  onActivar,
}: GrillaHorariaProps<B>) {
  const grilla = useMemo(() => armarGrilla(bloques, dias), [bloques, dias]);
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const [foco, setFoco] = useState<Posicion | null>(null);
  const [diaMovil, setDiaMovil] = useState(0);
  // Con mouse, el clic ya se procesa al soltar el arrastre. Se vuelve a
  // calcular en cada pointerdown, así no queda pegado si el arrastre termina
  // fuera de la celda (y el clic nunca llega a ella).
  const clicManejado = useRef(false);

  const modo = onSeleccionar ? "seleccion" : onActivar ? "activacion" : null;
  const estadoDe = (b: B): EstadoCelda => estado?.(b) ?? {};
  const habilitado = (b: B) => !estadoDe(b).deshabilitada;

  const enArrastre = useMemo(
    () =>
      arrastre
        ? new Set(
            bloquesEnRectangulo(
              grilla,
              arrastre.inicio,
              arrastre.actual,
              (b) => !estado?.(b)?.deshabilitada,
            ).map((b) => b.id),
          )
        : null,
    [arrastre, grilla, estado],
  );

  const marcado = (b: B) =>
    arrastre && enArrastre?.has(b.id)
      ? arrastre.marcar
      : seleccionados.has(b.id);

  // Terminar el arrastre al soltar en cualquier parte de la página.
  useEffect(() => {
    if (!arrastre) return;
    const a = arrastre;
    const soltar = () => {
      setArrastre(null);
      if (!onSeleccionar) return;
      const ids = bloquesEnRectangulo(grilla, a.inicio, a.actual, (b) =>
        Boolean(!estado?.(b)?.deshabilitada),
      )
        .map((b) => b.id)
        .filter((id) => seleccionados.has(id) !== a.marcar);
      if (ids.length > 0) onSeleccionar(ids, a.marcar);
    };
    const cancelar = () => setArrastre(null);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    return () => {
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
    };
  }, [arrastre, grilla, estado, seleccionados, onSeleccionar]);

  function alPresionar(e: React.PointerEvent, pos: Posicion, b: B) {
    clicManejado.current = false;
    if (modo !== "seleccion" || !habilitado(b)) return;
    if (e.pointerType === "touch" || e.button !== 0) return;
    e.preventDefault(); // evita seleccionar texto al arrastrar
    (e.currentTarget as HTMLElement).focus();
    clicManejado.current = true;
    setFoco(pos);
    setArrastre({ inicio: pos, actual: pos, marcar: !seleccionados.has(b.id) });
  }

  function alEntrar(pos: Posicion) {
    if (arrastre) setArrastre((a) => (a ? { ...a, actual: pos } : a));
  }

  function alHacerClic(e: React.MouseEvent, pos: Posicion, b: B) {
    setFoco(pos);
    // detail 0: activado con teclado (Enter o Espacio), siempre se procesa.
    if (e.detail !== 0 && clicManejado.current) return;
    if (!habilitado(b)) return;
    if (onSeleccionar) onSeleccionar([b.id], !seleccionados.has(b.id));
    else onActivar?.(b);
  }

  const celda = (b: B | null, pos: Posicion, enfocable: boolean) => (
    <Celda
      key={`${pos.fila}-${pos.columna}`}
      bloque={b}
      pos={pos}
      dia={grilla.dias[pos.columna]}
      modo={modo}
      estado={b ? estadoDe(b) : {}}
      marcado={b ? marcado(b) : false}
      enfocable={enfocable}
      alPresionar={alPresionar}
      alEntrar={alEntrar}
      alHacerClic={alHacerClic}
    />
  );

  const todas = grilla.dias.map((_, i) => i);
  const focoEn = (columnas: number[]) =>
    foco &&
    columnas.includes(foco.columna) &&
    grilla.filas[foco.fila]?.celdas[foco.columna]
      ? foco
      : primeraCelda(grilla, columnas);

  const focoEscritorio = focoEn(todas);
  const focoMovil = focoEn([diaMovil]);
  const iguales = (a: Posicion | null, b: Posicion) =>
    a?.fila === b.fila && a.columna === b.columna;

  return (
    <div className={cn(arrastre && "cursor-grabbing select-none")}>
      {/* Escritorio: todos los días. */}
      <VistaTeclado
        grilla={grilla}
        columnas={todas}
        foco={focoEscritorio}
        setFoco={setFoco}
        className="hidden md:block"
        titulo={titulo}
      >
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `104px repeat(${grilla.dias.length}, minmax(0, 1fr))`,
          }}
        >
          <div />
          {grilla.dias.map((dia) => (
            <div
              key={dia}
              className="font-heading px-0.5 pb-1 text-[15px] font-semibold"
            >
              {NOMBRE_DIA[dia]}
            </div>
          ))}
          {grilla.filas.map((fila, f) => (
            <FilaEscritorio key={f} fila={fila}>
              {fila.celdas.map((b, c) =>
                celda(
                  b,
                  { fila: f, columna: c },
                  iguales(focoEscritorio, { fila: f, columna: c }),
                ),
              )}
            </FilaEscritorio>
          ))}
        </div>
      </VistaTeclado>

      {/* Celular: un día a la vez. */}
      <div className="md:hidden">
        <div
          role="group"
          aria-label="Día"
          className="mb-3 grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${grilla.dias.length}, minmax(0, 1fr))`,
          }}
        >
          {grilla.dias.map((dia, i) => (
            <button
              key={dia}
              type="button"
              aria-pressed={i === diaMovil}
              aria-label={NOMBRE_DIA[dia]}
              onClick={() => setDiaMovil(i)}
              className={cn(
                "focus-visible:outline-ring h-11 rounded-lg border text-[15px] font-semibold focus-visible:outline-3 focus-visible:outline-offset-2",
                i === diaMovil
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card hover:bg-muted",
              )}
            >
              {NOMBRE_DIA_CORTO[dia]}
            </button>
          ))}
        </div>
        <VistaTeclado
          grilla={grilla}
          columnas={[diaMovil]}
          foco={focoMovil}
          setFoco={setFoco}
          titulo={`${titulo}, ${NOMBRE_DIA[grilla.dias[diaMovil]] ?? ""}`}
        >
          <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-1.5">
            {grilla.filas.map((fila, f) => (
              <FilaEscritorio key={f} fila={fila}>
                {celda(
                  fila.celdas[diaMovil],
                  { fila: f, columna: diaMovil },
                  iguales(focoMovil, { fila: f, columna: diaMovil }),
                )}
              </FilaEscritorio>
            ))}
          </div>
        </VistaTeclado>
      </div>
    </div>
  );
}

/** Contenedor que mueve el foco con las flechas entre las celdas visibles. */
function VistaTeclado({
  grilla,
  columnas,
  foco,
  setFoco,
  titulo,
  className,
  children,
}: {
  grilla: Grilla;
  columnas: number[];
  foco: Posicion | null;
  setFoco: (p: Posicion) => void;
  titulo: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const teclas: Record<string, Direccion> = {
    ArrowUp: "arriba",
    ArrowDown: "abajo",
    ArrowLeft: "izquierda",
    ArrowRight: "derecha",
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label={titulo}
      className={className}
      onKeyDown={(e) => {
        const direccion = teclas[e.key];
        if (!direccion || !foco) return;
        e.preventDefault();
        const nueva = moverFoco(grilla, foco, direccion, columnas);
        setFoco(nueva);
        ref.current
          ?.querySelector<HTMLElement>(
            `[data-celda="${nueva.fila}-${nueva.columna}"]`,
          )
          ?.focus();
      }}
    >
      {children}
    </div>
  );
}

function FilaEscritorio({
  fila,
  children,
}: {
  fila: Grilla["filas"][number];
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="flex flex-col justify-center tabular-nums">
        <span className="font-semibold whitespace-nowrap">
          {rangoHoras(fila.inicio, fila.termino)}
        </span>
        {fila.etiqueta && (
          <span className="text-muted-foreground text-[13px]">
            Bloque {fila.etiqueta}
          </span>
        )}
      </div>
      {children}
    </>
  );
}

function Celda<B extends BloqueGrilla>({
  bloque,
  pos,
  dia,
  modo,
  estado,
  marcado,
  enfocable,
  alPresionar,
  alEntrar,
  alHacerClic,
}: {
  bloque: B | null;
  pos: Posicion;
  dia: number;
  modo: "seleccion" | "activacion" | null;
  estado: EstadoCelda;
  marcado: boolean;
  enfocable: boolean;
  alPresionar: (e: React.PointerEvent, pos: Posicion, b: B) => void;
  alEntrar: (pos: Posicion) => void;
  alHacerClic: (e: React.MouseEvent, pos: Posicion, b: B) => void;
}) {
  const base = "min-h-16 rounded-lg px-2.5 py-2 text-sm";

  if (!bloque)
    return (
      <div
        aria-hidden
        className={cn(
          base,
          "text-muted-foreground border-muted-foreground/50 flex items-center justify-center border border-dashed",
        )}
      >
        Libre
      </div>
    );

  const { tono = "normal", texto, deshabilitada, resaltada, calor } = estado;
  const seleccion = modo === "seleccion";
  const etiqueta = [
    `${NOMBRE_DIA[dia]}, ${rangoHoras(bloque.horaInicio, bloque.horaTermino)}`,
    bloque.etiqueta && `bloque ${bloque.etiqueta}`,
    texto,
  ]
    .filter(Boolean)
    .join(", ");

  const propuesto = tono === "propuesto" && !deshabilitada;
  const clases = cn(
    base,
    "flex items-center gap-1.5 text-left font-medium transition-colors",
    marcado && propuesto
      ? "bg-primary/20 border-primary border-2 border-dashed"
      : marcado
        ? "bg-primary text-primary-foreground"
        : propuesto
          ? "bg-card border-primary/60 text-muted-foreground border-2 border-dashed"
          : deshabilitada || tono === "atenuado"
            ? "bg-muted text-muted-foreground"
            : calor
              ? CLASES_CALOR[calor]
              : tono === "exito"
                ? "bg-primary/15 border-primary/50 border"
                : tono === "aviso"
                  ? "bg-warning/20 border-warning/70 border"
                  : seleccion
                    ? "bg-card border-primary/70 border-2"
                    : "bg-card border",
    resaltada && "ring-foreground ring-offset-card ring-2 ring-offset-2",
  );

  if (!modo)
    return (
      <div role="img" aria-label={etiqueta} className={clases}>
        {texto}
      </div>
    );

  return (
    <button
      type="button"
      data-celda={`${pos.fila}-${pos.columna}`}
      tabIndex={enfocable ? 0 : -1}
      aria-label={etiqueta}
      aria-pressed={seleccion ? marcado : undefined}
      aria-disabled={deshabilitada || undefined}
      onPointerDown={(e) => alPresionar(e, pos, bloque)}
      onPointerEnter={() => alEntrar(pos)}
      onClick={(e) => alHacerClic(e, pos, bloque)}
      className={cn(
        clases,
        "focus-visible:outline-ring touch-manipulation focus-visible:outline-3 focus-visible:outline-offset-2",
        deshabilitada
          ? "cursor-not-allowed"
          : marcado && propuesto
            ? "hover:bg-primary/30 cursor-pointer"
            : marcado
              ? "hover:bg-primary/85 cursor-pointer"
              : calor
                ? // Sin cambiar el fondo, que daría un texto ilegible.
                  "hover:border-foreground/60 cursor-pointer"
                : "hover:bg-primary/10 cursor-pointer",
      )}
    >
      {seleccion && marcado && (
        <Check className="size-4 shrink-0" aria-hidden />
      )}
      <span>{texto}</span>
    </button>
  );
}

export type MuestraLeyenda =
  | "normal"
  | "disponible"
  | "marcado"
  | "elegido"
  | "atenuado"
  | "exito"
  | "aviso"
  | "propuesto"
  | "libre";

/** Leyenda de los estados que usa una pantalla. */
export function LeyendaGrilla({
  items,
}: {
  items: { muestra: MuestraLeyenda; texto: string }[];
}) {
  const muestra: Record<MuestraLeyenda, string> = {
    normal: "bg-card border",
    disponible: "bg-card border-primary border-2",
    marcado: "bg-primary",
    elegido:
      "bg-primary ring-foreground ring-offset-background ring-2 ring-offset-1",
    atenuado: "bg-muted",
    exito: "bg-primary/15 border-primary/50 border",
    aviso: "bg-warning/20 border-warning/70 border",
    propuesto: "border-primary/60 border-2 border-dashed",
    libre: "border-muted-foreground/50 border border-dashed",
  };
  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {items.map((item) => (
        <li key={item.muestra} className="flex items-center gap-2">
          <span
            aria-hidden
            className={cn("size-4 shrink-0 rounded", muestra[item.muestra])}
          />
          {item.texto}
        </li>
      ))}
    </ul>
  );
}

/** Escala del mapa de calor, de pocos a casi todos los votos. */
export function LeyendaCalor() {
  const niveles = [
    { clase: "bg-card border", texto: "Nadie" },
    { clase: CLASES_CALOR[1], texto: "Hasta 25 %" },
    { clase: CLASES_CALOR[2], texto: "Hasta 50 %" },
    { clase: CLASES_CALOR[3], texto: "Hasta 75 %" },
    { clase: CLASES_CALOR[4], texto: "Más de 75 %" },
  ];
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span className="text-foreground font-medium">Pueden ir:</span>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {niveles.map((n) => (
          <li key={n.texto} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn("size-4 shrink-0 rounded", n.clase)}
            />
            {n.texto}
          </li>
        ))}
      </ul>
    </div>
  );
}
