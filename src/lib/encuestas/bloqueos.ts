/**
 * Estado de los bloqueos que edita el ayudante (B02), separado del
 * componente para poder probarlo.
 *
 * Se guardan por separado lo que la base de datos ya confirmó y los cambios
 * que todavía se están guardando. Lo que se ve es lo confirmado con los
 * cambios pendientes aplicados en orden. Así, si un guardado falla, basta con
 * descartarlo: no se aplica su inverso sobre la pantalla, que podría deshacer
 * un cambio posterior o desbloquear bloques que ya estaban bloqueados.
 */

export interface Operacion {
  id: number;
  ids: readonly string[];
  bloquear: boolean;
}

export interface EstadoBloqueos {
  /** Bloqueados según la base de datos. */
  confirmados: ReadonlySet<string>;
  /** Los bloqueados que mandó el servidor la última vez, como clave. */
  origen: string;
  /** Cambios enviados que aún no responden, en orden. */
  pendientes: readonly Operacion[];
}

function clave(bloqueados: readonly string[]): string {
  return [...bloqueados].sort().join(",");
}

function aplicar(
  base: ReadonlySet<string>,
  op: Operacion,
): ReadonlySet<string> {
  const nuevo = new Set(base);
  for (const id of op.ids) {
    if (op.bloquear) nuevo.add(id);
    else nuevo.delete(id);
  }
  return nuevo;
}

export function crearEstado(bloqueados: readonly string[]): EstadoBloqueos {
  return {
    confirmados: new Set(bloqueados),
    origen: clave(bloqueados),
    pendientes: [],
  };
}

/**
 * Toma los bloqueados que vuelve a mandar el servidor (por ejemplo, al
 * refrescar la página) como lo confirmado, manteniendo los cambios
 * pendientes encima. Si no cambiaron, devuelve el mismo estado.
 */
export function sincronizar(
  estado: EstadoBloqueos,
  bloqueados: readonly string[],
): EstadoBloqueos {
  const nueva = clave(bloqueados);
  if (nueva === estado.origen) return estado;
  return { ...estado, confirmados: new Set(bloqueados), origen: nueva };
}

export function agregar(estado: EstadoBloqueos, op: Operacion): EstadoBloqueos {
  return { ...estado, pendientes: [...estado.pendientes, op] };
}

/** El guardado salió bien: el cambio pasa a lo confirmado. */
export function confirmar(estado: EstadoBloqueos, id: number): EstadoBloqueos {
  const op = estado.pendientes.find((p) => p.id === id);
  if (!op) return estado;
  return {
    ...estado,
    confirmados: aplicar(estado.confirmados, op),
    pendientes: estado.pendientes.filter((p) => p.id !== id),
  };
}

/** El guardado falló: el cambio se descarta y lo confirmado no se toca. */
export function descartar(estado: EstadoBloqueos, id: number): EstadoBloqueos {
  return {
    ...estado,
    pendientes: estado.pendientes.filter((p) => p.id !== id),
  };
}

/** Lo que se ve: lo confirmado con los cambios pendientes encima. */
export function visibles(estado: EstadoBloqueos): ReadonlySet<string> {
  return estado.pendientes.reduce(aplicar, estado.confirmados);
}
