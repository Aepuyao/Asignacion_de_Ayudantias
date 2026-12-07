import { redirect } from "next/navigation";
import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
}

/**
 * Usuario de la sesión actual. Si no hay sesión, redirige a ingreso, y si la
 * sesión es de una cuenta que ya no existe, la cierra y también lleva a
 * ingreso. Se memoriza por petición, así que se puede llamar desde varios
 * componentes.
 */
export const obtenerUsuario = cache(async (): Promise<Usuario> => {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/ingreso");

  const { data: perfil, error } = await supabase
    .from("usuario")
    .select("nombre, email")
    .eq("id_usuario", claims.sub)
    .maybeSingle();
  // La sesión sigue siendo válida hasta que vence, aunque la cuenta se borre.
  if (!error && !perfil) redirect("/auth/salir");

  return {
    id: claims.sub,
    nombre: perfil?.nombre ?? "",
    email: perfil?.email ?? claims.email ?? "",
  };
});
