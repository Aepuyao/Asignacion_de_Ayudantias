import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { configSupabase } from "./config";

let cliente: SupabaseClient | null = null;

/**
 * Cliente de Supabase para el navegador. Por ahora solo se usa para Realtime
 * (B03): los datos se leen y escriben en el servidor.
 */
export function clienteNavegador(): SupabaseClient {
  if (!cliente) {
    const { url, clave } = configSupabase();
    cliente = createBrowserClient(url, clave);
  }
  return cliente;
}
