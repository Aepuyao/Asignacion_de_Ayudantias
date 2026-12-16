import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { Marca } from "@/components/marca";
import { Navegacion } from "@/components/navegacion";
import { SelectorTema } from "@/components/tema";
import { Button } from "@/components/ui/button";
import { cerrarSesion } from "@/lib/auth/acciones";
import { obtenerUsuario } from "@/lib/auth/usuario";

/** Encabezado de las páginas con sesión. */
export function Encabezado() {
  return (
    <header className="bg-card border-b">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <span className="hidden sm:contents">
          <Marca href="/asignaciones" />
        </span>
        <Navegacion />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Suspense fallback={null}>
            <CorreoUsuario />
          </Suspense>
          <SelectorTema />
          <form action={cerrarSesion}>
            <Button
              type="submit"
              variant="ghost"
              className="h-11 px-3 text-base"
            >
              <LogOut aria-hidden />
              <span className="hidden sm:inline">Cerrar sesión</span>
              <span className="sr-only sm:hidden">Cerrar sesión</span>
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}

async function CorreoUsuario() {
  const usuario = await obtenerUsuario();
  return (
    <span className="text-muted-foreground hidden max-w-56 truncate text-sm md:inline">
      {usuario.email}
    </span>
  );
}
