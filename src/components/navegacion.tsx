"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "cn";

const SECCIONES = [
  { href: "/asignaciones", texto: "Asignaciones" },
  { href: "/encuestas", texto: "Encuestas" },
  { href: "/planillas", texto: "Planillas" },
] as const;

/**
 * Secciones principales de la aplicación, en el encabezado. La ruta actual
 * solo se conoce al pedir la página, así que mientras tanto se muestran los
 * enlaces sin destacar ninguno.
 */
export function Navegacion() {
  return (
    <Suspense fallback={<Enlaces ruta="" />}>
      <EnlacesConRuta />
    </Suspense>
  );
}

function EnlacesConRuta() {
  return <Enlaces ruta={usePathname()} />;
}

function Enlaces({ ruta }: { ruta: string }) {
  return (
    <nav aria-label="Principal">
      <ul className="flex items-center gap-1">
        {SECCIONES.map((s) => {
          const actual = ruta === s.href || ruta.startsWith(`${s.href}/`);
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  "focus-visible:outline-ring inline-flex h-11 items-center rounded-md px-2.5 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 sm:px-3",
                  actual
                    ? "text-foreground bg-muted"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s.texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
