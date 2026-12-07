import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configSupabase } from "./config";

/**
 * Cliente de Supabase para componentes de servidor, acciones y rutas. Usa la
 * sesión guardada en las cookies, así que las consultas pasan por RLS como el
 * usuario que hizo la petición.
 */
export async function crearClienteServidor() {
  // cookies() primero: así el prerender se detiene aquí y no exige las
  // variables de entorno al compilar.
  const almacen = await cookies();
  const { url, clave } = configSupabase();

  return createServerClient(url, clave, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(cookiesNuevas) {
        try {
          for (const { name, value, options } of cookiesNuevas)
            almacen.set(name, value, options);
        } catch {
          // En un componente de servidor no se pueden escribir cookies. No
          // importa: el proxy ya renovó la sesión antes de renderizar.
        }
      },
    },
  });
}
