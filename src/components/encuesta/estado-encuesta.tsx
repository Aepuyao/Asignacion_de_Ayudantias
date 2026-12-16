import { cn } from "cn";

/** Etiqueta "Abierta" o "Cerrada" de una encuesta. */
export function EstadoEncuesta({ abierta }: { abierta: boolean }) {
  return (
    <span
      className={cn(
        "w-fit rounded-md border px-2 py-0.5 text-xs font-semibold",
        abierta
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-muted text-muted-foreground",
      )}
    >
      {abierta ? "Abierta" : "Cerrada"}
    </span>
  );
}
