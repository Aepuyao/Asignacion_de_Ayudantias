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
  return calcularEnLinea(await leer(supabase, idAsignacion)).estado;
}

/**
 * Vuelve a calcular la asignación automática y la guarda (T21). Si otra
 * persona guardó entre la lectura y el guardado, se repite con los datos
 * nuevos. Devuelve si se guardó y el estado de quien llama (null si no es
 * participante o no se guardó).
 */
export async function recalcularEnLinea(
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
    if (!error && data === true)
      return { guardado: true, estado: calculo.estado };
    if (error && !error.message.includes("Resultado no válido")) break;
  }
  return { guardado: false, estado: null };
}
