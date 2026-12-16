"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { clienteNavegador } from "@/lib/supabase/cliente";

/** Espera para juntar varios avisos seguidos en una sola recarga. */
const ESPERA = 400;

type Conexion = "conectando" | "conectado" | "desconectado";

/**
 * Mantiene al día la página de una encuesta (B03). La base de datos avisa en
 * el canal público "encuesta:CODIGO" cada vez que cambia una respuesta, un
 * bloqueo o el estado de la encuesta. El aviso no trae datos: la página se
 * vuelve a pedir al servidor, que solo entrega lo que cada uno puede ver.
 * Al conectarse (y al reconectarse después de perder la conexión) también se
 * recarga, para no perder cambios ocurridos entremedio.
 */
export function EnVivo({
  codigo,
  className,
}: {
  codigo: string;
  className?: string;
}) {
  const router = useRouter();
  const [conexion, setConexion] = useState<Conexion>("conectando");

  useEffect(() => {
    const supabase = clienteNavegador();
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const recargar = () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => router.refresh(), ESPERA);
    };

    const canal = supabase
      .channel(`encuesta:${codigo}`, { config: { private: false } })
      .on("broadcast", { event: "cambio" }, recargar)
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") {
          setConexion("conectado");
          recargar();
        } else if (estado !== "CLOSED") setConexion("desconectado");
      });

    return () => {
      clearTimeout(temporizador);
      void supabase.removeChannel(canal);
    };
  }, [codigo, router]);

  return (
    <p
      role="status"
      className={cn(
        "text-muted-foreground flex items-center gap-2 text-sm",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2.5 rounded-full",
          conexion === "conectado"
            ? "bg-primary"
            : conexion === "conectando"
              ? "bg-muted-foreground/50"
              : "bg-warning",
        )}
      />
      {conexion === "conectado"
        ? "Se actualiza en vivo"
        : conexion === "conectando"
          ? "Conectando…"
          : "Sin conexión en vivo; reintentando…"}
    </p>
  );
}
