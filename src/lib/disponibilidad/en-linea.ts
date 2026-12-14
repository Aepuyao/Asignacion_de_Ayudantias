import {
  calcularEnLinea,
  leerEntradaEnLinea,
  type CalculoEnLinea,
  type EntradaEnLinea,
  type EstadoPostulante,
} from "@/lib/asignacion/en-linea";
import { crearClienteServidor } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

/** Veces que se repite el cálculo si otra persona guardó entremedio. */
const INTENTOS = 4;

/** Datos de entrada_en_linea, para el postulante o el encargado. */
export async function leer(
  supabase: Cliente,
  idAsignacion: string,
): Promise<EntradaEnLinea> {
  const { data, error } = await supabase.rpc("entrada_en_linea", {
    p_asignacion: idAsignacion,
  });
  if (error)
    throw new Error("No se pudieron cargar los datos de la asignación");
  return leerEntradaEnLinea(data);
}

/**
 * Estado del postulante con la asignación guardada, sin guardar nada. Null
 * si quien consulta no participa.
 */
export async function consultarEnLinea(
  idAsignacion: string,
): Promise<EstadoPostulante | null> {
  const supabase = await crearClienteServidor();
  return calcularEnLinea(await leer(supabase, idAsignacion), false).estado;
}

/**
 * Vuelve a calcular la asignación automática y la guarda (T21). Si otra
 * persona guardó entre la lectura y el guardado, se repite con los datos
 * nuevos. Devuelve si se guardó y el estado de quien llama (null si no es
 * participante o no se guardó).
 *
 * Nunca lanza: se llama después de un cambio que ya quedó guardado, y ese
 * cambio no debe informarse como fallido. Si no se pudo recalcular, el
 * próximo cambio lo hará; la causa queda en el registro del servidor.
 */
export async function recalcularEnLinea(
  idAsignacion: string,
): Promise<{ guardado: boolean; estado: EstadoPostulante | null }> {
  try {
    return await intentarRecalcular(idAsignacion);
  } catch (e) {
    console.error("No se pudo recalcular la asignación en línea", e);
    return { guardado: false, estado: null };
  }
}

async function intentarRecalcular(
  idAsignacion: string,
): Promise<{ guardado: boolean; estado: EstadoPostulante | null }> {
  const supabase = await crearClienteServidor();
  for (let intento = 0; intento < INTENTOS; intento++) {
    const datos = await leer(supabase, idAsignacion);
    const calculo: CalculoEnLinea = calcularEnLinea(datos);
    const { data, error } = await supabase.rpc("guardar_en_linea", {
      p_asignacion: idAsignacion,
      p_version: datos.version,
      p_resultados: calculo.asignaciones.map((a) => ({
        s: a.idSeleccion,
        h: a.idHorario,
      })),
    });
    // Un rechazo por validez también puede venir de un cambio de otra persona
    // que aún no recalcula (por ejemplo, desmarcó un bloque): se reintenta.
    if (!error && data === true) {
      await sincronizarAvisos(supabase, idAsignacion, calculo);
      return { guardado: true, estado: calculo.estado };
    }
    if (error && !error.message.includes("Resultado no válido")) {
      console.error("guardar_en_linea rechazó el recálculo", error.message);
      break;
    }
  }
  return { guardado: false, estado: null };
}

/**
 * Deja vigentes los avisos del sistema del cálculo (T24). Si falla, la
 * asignación ya quedó guardada: el próximo recálculo los sincroniza.
 */
async function sincronizarAvisos(
  supabase: Cliente,
  idAsignacion: string,
  calculo: CalculoEnLinea,
): Promise<void> {
  const { error } = await supabase.rpc("sincronizar_avisos_sistema", {
    p_asignacion: idAsignacion,
    p_avisos: calculo.avisos.map((a) => ({
      s: a.idSeleccion,
      bloques: a.bloques,
    })),
  });
  if (error)
    console.error("No se pudieron sincronizar los avisos", error.message);
}
