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
