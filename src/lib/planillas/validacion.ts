/*
 * Validación de los bloques de una planilla propia (B05). La base de datos
 * repite las reglas importantes (topes y bloques con horarios); esto da
 * mensajes junto a cada campo antes de enviar.
 */

export const LARGO_MAXIMO_ETIQUETA_BLOQUE = 20;

/** Días que se pueden elegir: 1 = lunes … 7 = domingo. */
export const DIAS = [1, 2, 3, 4, 5, 6, 7] as const;

export interface DatosBloque {
  dia: number;
  /** "HH:MM". */
  horaInicio: string;
  horaTermino: string;
  etiqueta: string | null;
}

export type ErroresBloque = Partial<
  Record<"dia" | "horaInicio" | "horaTermino" | "etiqueta", string>
>;

export interface ValoresBloque {
  dia: string;
  horaInicio: string;
  horaTermino: string;
  etiqueta: string;
}

/** Bloque existente, para revisar topes. */
export interface BloqueExistente {
  id: string;
  dia: number;
  horaInicio: string;
  horaTermino: string;
}

/** Uso de un bloque: horarios, marcas de disponibilidad y votos. */
export interface UsoBloque {
  horarios: number;
  marcas: number;
  votos: number;
}

export const SIN_USO: UsoBloque = { horarios: 0, marcas: 0, votos: 0 };

const HORA = /^([01]\d|2[0-3]):([0-5]\d)(:00)?$/;

/** "8:15", "08:15" u "08:15:00" → "08:15"; null si no es una hora válida. */
export function normalizarHora(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim().replace(/^(\d):/, "0$1:");
  const m = HORA.exec(texto);
  return m ? `${m[1]}:${m[2]}` : null;
}

function minutos(hora: string): number {
  const [h, m] = hora.split(":");
  return Number(h) * 60 + Number(m);
}

/** Valores del formulario tal como se enviaron, para volver a mostrarlos. */
export function valoresBloque(formulario: FormData): ValoresBloque {
  const texto = (campo: string) => String(formulario.get(campo) ?? "");
  return {
    dia: texto("dia"),
    horaInicio: texto("horaInicio"),
    horaTermino: texto("horaTermino"),
    etiqueta: texto("etiqueta"),
  };
}

/** Lee y valida día, horas y etiqueta (opcional) de un bloque. */
export function leerBloque(formulario: FormData): {
  datos: DatosBloque;
  errores: ErroresBloque;
} {
  const valores = valoresBloque(formulario);
  const dia = /^\d$/.test(valores.dia) ? Number(valores.dia) : NaN;
  const horaInicio = normalizarHora(valores.horaInicio);
  const horaTermino = normalizarHora(valores.horaTermino);
  const etiqueta = valores.etiqueta.trim().replace(/\s+/g, " ");

  const errores: ErroresBloque = {};
  if (!(DIAS as readonly number[]).includes(dia)) errores.dia = "Elige un día.";
  if (!horaInicio) errores.horaInicio = "Escribe una hora de inicio.";
  if (!horaTermino) errores.horaTermino = "Escribe una hora de término.";
  else if (horaInicio && minutos(horaTermino) <= minutos(horaInicio))
    errores.horaTermino = "Debe ser después de la hora de inicio.";
  if (etiqueta.length > LARGO_MAXIMO_ETIQUETA_BLOQUE)
    errores.etiqueta = `La etiqueta puede tener hasta ${LARGO_MAXIMO_ETIQUETA_BLOQUE} caracteres.`;

  return {
    datos: {
      dia,
      horaInicio: horaInicio ?? "",
      horaTermino: horaTermino ?? "",
      etiqueta: etiqueta || null,
    },
    errores,
  };
}

/**
 * El primer bloque del mismo día que se cruza con el horario dado, sin
 * contar el bloque que se está editando. Bloques que solo se tocan (uno
 * termina cuando el otro empieza) no se topan.
 */
export function bloqueQueSeTopa<B extends BloqueExistente>(
  datos: Pick<DatosBloque, "dia" | "horaInicio" | "horaTermino">,
  bloques: readonly B[],
  idEditado?: string,
): B | undefined {
  const inicio = minutos(datos.horaInicio);
  const termino = minutos(datos.horaTermino);
  return bloques.find(
    (b) =>
      b.id !== idEditado &&
      b.dia === datos.dia &&
      minutos(b.horaInicio) < termino &&
      inicio < minutos(b.horaTermino),
  );
}

/** ¿Cambia el día o las horas del bloque (no solo la etiqueta)? */
export function cambiaHorario(
  antes: BloqueExistente,
  despues: Pick<DatosBloque, "dia" | "horaInicio" | "horaTermino">,
): boolean {
  return (
    antes.dia !== despues.dia ||
    normalizarHora(antes.horaInicio) !== despues.horaInicio ||
    normalizarHora(antes.horaTermino) !== despues.horaTermino
  );
}

/**
 * Lo que se pierde o cambia al mover o borrar un bloque sin horarios, para
 * pedir confirmación: "3 marcas de disponibilidad y 5 votos de encuestas".
 * Vacío si nadie lo usa.
 */
export function describirUso(uso: UsoBloque): string {
  const partes: string[] = [];
  if (uso.marcas > 0)
    partes.push(
      `${uso.marcas} ${uso.marcas === 1 ? "marca" : "marcas"} de disponibilidad`,
    );
  if (uso.votos > 0)
    partes.push(
      `${uso.votos} ${uso.votos === 1 ? "voto" : "votos"} de encuestas`,
    );
  return partes.join(" y ");
}
