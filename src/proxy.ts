import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configSupabase } from "@/lib/supabase/config";
import { esRutaPublica, INICIO } from "@/lib/rutas";

/**
 * Renueva la sesión de Supabase en cada petición y hace la redirección
 * optimista: sin sesión no se entra a las páginas privadas y con sesión no se
 * vuelve a ingreso o registro. La autorización real la hacen las políticas RLS
 * y la capa de datos (src/lib/auth.ts).
 */
export async function proxy(request: NextRequest) {
  const { url, clave } = configSupabase();
  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesNuevas, encabezados) {
        for (const { name, value } of cookiesNuevas)
          request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of cookiesNuevas)
          respuesta.cookies.set(name, value, options);
        for (const [clave, valor] of Object.entries(encabezados))
          respuesta.headers.set(clave, valor);
      },
    },
  });

  // No poner código entre createServerClient y getClaims: getClaims es lo que
  // renueva la sesión vencida.
  const { data } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims);
  const ruta = request.nextUrl.pathname;

  if (!conSesion && !esRutaPublica(ruta)) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/ingreso";
    destino.search = "";
    destino.searchParams.set("siguiente", ruta + request.nextUrl.search);
    return redirigir(destino, respuesta);
  }

  if (conSesion && ["/", "/ingreso", "/registro"].includes(ruta)) {
    const destino = request.nextUrl.clone();
    destino.pathname = INICIO;
    destino.search = "";
    return redirigir(destino, respuesta);
  }

  return respuesta;
}

/** Redirige conservando las cookies de sesión que se acaban de renovar. */
function redirigir(destino: URL, respuesta: NextResponse) {
  const redireccion = NextResponse.redirect(destino);
  for (const cookie of respuesta.cookies.getAll())
    redireccion.cookies.set(cookie);
  return redireccion;
}

export const config = {
  matcher: [
    // Todo menos archivos estáticos e imágenes.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
