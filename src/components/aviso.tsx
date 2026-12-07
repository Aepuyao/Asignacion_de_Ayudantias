import { cn } from "cn";

/** Mensaje destacado: error de un formulario o aviso que no bloquea. */
export function Aviso({
  tipo = "error",
  children,
  className,
}: {
  tipo?: "error" | "aviso" | "exito";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-3 text-sm",
        tipo === "error" &&
          "border-destructive/40 bg-destructive/10 text-destructive",
        tipo === "aviso" && "border-warning/50 bg-warning/15 text-foreground",
        tipo === "exito" && "border-primary/40 bg-primary/10 text-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}
