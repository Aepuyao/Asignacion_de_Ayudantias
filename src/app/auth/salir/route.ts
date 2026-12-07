import { NextResponse, type NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/server";

/**
 * Cierra la sesión cuando la cuenta ya no existe (por ejemplo, se borró de la
 * base de datos) y lleva a ingreso. Es una ruta y no una página porque solo
 * aquí se pueden borrar las cookies de sesión.
 */
export async function GET(request: NextRequest) {
  const supabase = await crearClienteServidor();
  // "local": la cuenta ya no existe en Supabase, solo hay que borrar las cookies.
  await supabase.auth.signOut({ scope: "local" });

  const destino = request.nextUrl.clone();
  destino.pathname = "/ingreso";
  destino.search = "";
  destino.searchParams.set("error", "cuenta");
  return NextResponse.redirect(destino);
}
