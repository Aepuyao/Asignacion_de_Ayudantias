import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** Ruta de navegación: "Mis asignaciones › Cálculo I". */
export function RutaNavegacion({
  pasos,
}: {
  pasos: { texto: string; href?: string }[];
}) {
  return (
    <nav aria-label="Ruta" className="text-muted-foreground mb-3 text-sm">
      <ol className="flex flex-wrap items-center gap-1">
        {pasos.map((paso, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-4" aria-hidden />}
            {paso.href ? (
              <Link
                href={paso.href}
                className="hover:text-foreground underline-offset-4 hover:underline"
              >
                {paso.texto}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground">
                {paso.texto}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
