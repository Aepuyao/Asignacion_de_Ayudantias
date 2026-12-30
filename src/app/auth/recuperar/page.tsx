"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect } from "react";
import { configSupabase } from "@/lib/supabase/config";

/**
 * Destino del enlace del correo para recuperar la contraseña. Supabase deja la
 * sesión en el fragmento de la URL (#access_token=…&refresh_token=…), que solo
 * se lee en el navegador: se guarda la sesión en las cookies y se lleva a
 * definir la contraseña nueva.
 */
export default function PaginaRecuperar() {
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = parametros.get("access_token");
    const refreshToken = parametros.get("refresh_token");

    async function abrirSesion() {
      if (accessToken && refreshToken) {
        const { url, clave } = configSupabase();
        const supabase = createBrowserClient(url, clave, {
          isSingleton: false,
          auth: { detectSessionInUrl: false },
        });
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (!error) {
          window.location.replace("/nueva-contrasena");
          return;
        }
      }
      window.location.replace("/recuperar?error=enlace");
    }
    void abrirSesion();
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <p role="status" className="text-muted-foreground">
        Verificando el enlace…
      </p>
    </main>
  );
}
