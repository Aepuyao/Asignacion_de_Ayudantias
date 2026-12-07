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
