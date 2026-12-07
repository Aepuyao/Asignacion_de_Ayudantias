import { redirect } from "next/navigation";
import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
}

/**
 * Usuario de la sesión actual. Si no hay sesión, redirige a ingreso. Se
 * memoriza por petición, así que se puede llamar desde varios componentes.
 */
export const obtenerUsuario = cache(async (): Promise<Usuario> => {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/ingreso");

  const { data: perfil } = await supabase
    .from("usuario")
    .select("nombre, email")
    .eq("id_usuario", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    nombre: perfil?.nombre ?? "",
    email: perfil?.email ?? claims.email ?? "",
  };
});
