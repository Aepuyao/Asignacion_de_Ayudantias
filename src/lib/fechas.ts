const FECHA_HORA = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Santiago",
});

/**
 * "7 dic, 14:30" en hora de Chile. Formatear en el servidor y pasar el texto
 * a los componentes de cliente, para que no difiera al hidratar.
 */
export function fechaHora(iso: string): string {
  return FECHA_HORA.format(new Date(iso));
}

const PARTES = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Santiago",
});

/** "2026-12-20T23:59" en hora de Chile, para un input datetime-local. */
export function paraCampoFecha(iso: string): string {
  const p = Object.fromEntries(
    PARTES.formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Minutos que la hora de Chile va adelante de UTC en ese instante. */
function desfaseChile(instante: number): number {
  const p = Object.fromEntries(
    PARTES.formatToParts(new Date(instante)).map((x) => [x.type, x.value]),
  );
  const comoUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
  );
  return Math.round((comoUtc - instante) / 60_000);
}

/**
 * Inverso de paraCampoFecha: "2026-12-20T23:59" leído en hora de Chile, sin
 * importar la zona del navegador ni del servidor. Null si no es válido.
 */
export function desdeCampoFecha(valor: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor);
  if (!m) return null;
  const [anio, mes, dia, hora, minuto] = m.slice(1).map(Number);
  const local = Date.UTC(anio, mes - 1, dia, hora, minuto);
  if (Number.isNaN(local)) return null;
  // El desfase depende del instante (horario de verano): se ajusta dos veces.
  let instante = local - desfaseChile(local) * 60_000;
  instante = local - desfaseChile(instante) * 60_000;
  const fecha = new Date(instante);
  return paraCampoFecha(fecha.toISOString()) === valor
    ? fecha.toISOString()
    : null;
}
