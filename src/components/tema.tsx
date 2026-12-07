"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { cn } from "cn";
import {
  aplicarTema,
  guardarTema,
  temaDelSistema,
  temaGuardado,
} from "@/lib/tema";

/**
 * Mantiene el tema aplicado: lo repone si React limpia las clases de <html>
 * (pasa en desarrollo) y sigue al sistema mientras no haya preferencia.
 */
export function AplicadorTema() {
  useLayoutEffect(() => {
    aplicarTema(temaGuardado() ?? temaDelSistema());
    const consulta = matchMedia("(prefers-color-scheme: dark)");
    const alCambiar = () => {
      if (!temaGuardado()) aplicarTema(temaDelSistema());
    };
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);
  return null;
}

function suscribir(avisar: () => void) {
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observador.disconnect();
}

const esOscuro = () => document.documentElement.classList.contains("dark");

/** Botón para cambiar entre tema claro y oscuro. */
export function SelectorTema({ className }: { className?: string }) {
  // En el servidor no se conoce el tema: null hasta hidratar.
  const oscuro = useSyncExternalStore(suscribir, esOscuro, () => null);

  return (
    <button
      type="button"
      aria-pressed={oscuro ?? undefined}
      aria-label="Tema oscuro"
      title={oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      onClick={() => guardarTema(esOscuro() ? "claro" : "oscuro")}
      className={cn(
        "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-3 focus-visible:outline-offset-2",
        className,
      )}
    >
      {oscuro ? (
        <Sun className="size-5" aria-hidden />
      ) : (
        <Moon className="size-5" aria-hidden />
      )}
    </button>
  );
}
