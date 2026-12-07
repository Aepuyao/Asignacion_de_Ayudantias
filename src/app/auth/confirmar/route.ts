import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/server";
import { INICIO } from "@/lib/rutas";

/**
 * Destino del enlace del correo de confirmación. Acepta los dos formatos que
 * usa Supabase: ?code= (flujo PKCE) y ?token_hash=&type= (plantilla propia).
 */
export async function GET(request: NextRequest) {
  const parametros = request.nextUrl.searchParams;
  const codigo = parametros.get("code");
  const tokenHash = parametros.get("token_hash");
  const tipo = parametros.get("type") as EmailOtpType | null;

  const supabase = await crearClienteServidor();
  let ok = false;
  if (codigo) {
    ok = !(await supabase.auth.exchangeCodeForSession(codigo)).error;
  } else if (tokenHash && tipo) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo }))
      .error;
  }

  const destino = request.nextUrl.clone();
  destino.search = "";
  if (ok) {
    destino.pathname = INICIO;
  } else {
    destino.pathname = "/ingreso";
    destino.searchParams.set("error", "confirmacion");
  }
  return NextResponse.redirect(destino);
}
