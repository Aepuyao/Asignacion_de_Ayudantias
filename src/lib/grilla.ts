/**
 * Lógica de la grilla horaria (T08), separada del componente para poder
 * probarla: arma las filas a partir de los bloques de una planilla, calcula
 * el rectángulo de una selección por arrastre y la navegación con teclado.
 */

export interface BloqueGrilla {
  id: string;
  /** 1 = lunes … 7 = domingo. */
  dia: number;
  /** "HH:MM" o "HH:MM:SS". */
  horaInicio: string;
  horaTermino: string;
  etiqueta: string | null;
}

export interface FilaGrilla<B extends BloqueGrilla = BloqueGrilla> {
  inicio: string;
  termino: string;
  /** Etiqueta común de la fila ("1-2"), o null si los días no coinciden. */
  etiqueta: string | null;
  /** Una celda por día de `dias`; null si ese día no tiene el bloque. */
  celdas: (B | null)[];
}

export interface Grilla<B extends BloqueGrilla = BloqueGrilla> {
  dias: number[];
  filas: FilaGrilla<B>[];
}

export interface Posicion {
  fila: number;
  columna: number;
}

export const NOMBRE_DIA: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

export const NOMBRE_DIA_CORTO: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

/** "08:15:00" → "8:15". */
export function formatoHora(hora: string): string {
  const [h, m] = hora.split(":");
  return `${Number(h)}:${m}`;
}

/** "8:15–9:25". */
export function rangoHoras(inicio: string, termino: string): string {
  return `${formatoHora(inicio)}–${formatoHora(termino)}`;
}

/** "HH:MM" con cero inicial, para ordenar y comparar. */
function claveHora(hora: string): string {
  const [h, m] = hora.split(":");
  return `${h.padStart(2, "0")}:${m}`;
}

/**
 * Ordena los bloques en filas (una por horario de inicio y término) y
 * columnas (una por día). Sin `dias`, usa de lunes a viernes más los días que
 * aparezcan en los bloques.
 */
export function armarGrilla<B extends BloqueGrilla>(
  bloques: readonly B[],
  dias?: readonly number[],
): Grilla<B> {
  const columnas = dias
    ? [...dias]
    : [...new Set([1, 2, 3, 4, 5, ...bloques.map((b) => b.dia)])].sort(
        (a, b) => a - b,
      );

  const porFila = new Map<string, B[]>();
  for (const b of bloques) {
    const clave = `${claveHora(b.horaInicio)}|${claveHora(b.horaTermino)}`;
    const lista = porFila.get(clave);
    if (lista) lista.push(b);
    else porFila.set(clave, [b]);
  }

  const filas = [...porFila.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([clave, lista]) => {
      const [inicio, termino] = clave.split("|");
      const etiquetas = new Set(lista.map((b) => b.etiqueta));
      return {
        inicio,
        termino,
        etiqueta: etiquetas.size === 1 ? lista[0].etiqueta : null,
        celdas: columnas.map((dia) => lista.find((b) => b.dia === dia) ?? null),
      };
    });

  return { dias: columnas, filas };
}

/**
 * Bloques dentro del rectángulo que va de `a` a `b` (incluidos), sin los
 * huecos ni los que `habilitado` descarta. Es lo que marca un arrastre.
 */
export function bloquesEnRectangulo<B extends BloqueGrilla>(
  grilla: Grilla<B>,
  a: Posicion,
  b: Posicion,
  habilitado: (bloque: B) => boolean = () => true,
): B[] {
  const resultado: B[] = [];
  const [f0, f1] = [Math.min(a.fila, b.fila), Math.max(a.fila, b.fila)];
  const [c0, c1] = [
    Math.min(a.columna, b.columna),
    Math.max(a.columna, b.columna),
  ];
  for (let f = f0; f <= f1; f++)
    for (let c = c0; c <= c1; c++) {
      const bloque = grilla.filas[f]?.celdas[c];
      if (bloque && habilitado(bloque)) resultado.push(bloque);
    }
  return resultado;
}

export type Direccion = "arriba" | "abajo" | "izquierda" | "derecha";

/**
 * Siguiente celda con bloque en esa dirección, saltando huecos. Se limita a
 * las columnas visibles (en celular se ve un día a la vez). Si no hay, se
 * queda donde está.
 */
export function moverFoco(
  grilla: Grilla,
  desde: Posicion,
  direccion: Direccion,
  columnasVisibles: readonly number[] = grilla.dias.map((_, i) => i),
): Posicion {
  const existe = (p: Posicion) => grilla.filas[p.fila]?.celdas[p.columna];
  if (direccion === "arriba" || direccion === "abajo") {
    const paso = direccion === "abajo" ? 1 : -1;
    for (
      let f = desde.fila + paso;
      f >= 0 && f < grilla.filas.length;
      f += paso
    )
      if (existe({ fila: f, columna: desde.columna }))
        return { fila: f, columna: desde.columna };
    return desde;
  }
  const paso = direccion === "derecha" ? 1 : -1;
  const i = columnasVisibles.indexOf(desde.columna);
  for (let j = i + paso; j >= 0 && j < columnasVisibles.length; j += paso) {
    const columna = columnasVisibles[j];
    if (existe({ fila: desde.fila, columna }))
      return { fila: desde.fila, columna };
  }
  return desde;
}

/** Primera celda con bloque (de arriba abajo) en las columnas dadas. */
export function primeraCelda(
  grilla: Grilla,
  columnasVisibles: readonly number[] = grilla.dias.map((_, i) => i),
): Posicion | null {
  for (let fila = 0; fila < grilla.filas.length; fila++)
    for (const columna of columnasVisibles)
      if (grilla.filas[fila].celdas[columna]) return { fila, columna };
  return null;
}
