import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarRange, Copy } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import {
  listarMisPlanillas,
  type ResumenPlanilla,
} from "@/lib/planillas/datos";

export const metadata: Metadata = { title: "Mis planillas · Ayudantías" };

export default function PaginaPlanillas() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Mis planillas
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Si tu horario no calza con la planilla USM, copia una planilla y ajusta
        sus bloques. Después la eliges al crear una asignación o una encuesta.
      </p>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <Suspense fallback={<ListaCargando />}>
          <ListaPlanillas />
        </Suspense>
        <aside>
          <section className="bg-card rounded-xl border p-5">
            <h2 className="text-lg font-bold">Copiar una planilla</h2>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">
              Parte de la USM o de una tuya, con todos sus bloques.
            </p>
            <Link
              href="/planillas/nueva"
              className={cn(buttonVariants(), "h-[46px] w-full text-base")}
            >
              <Copy aria-hidden />
              Copiar planilla
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

/** "En uso en 2 asignaciones y 1 encuesta", o null si nadie la usa. */
function usos(p: ResumenPlanilla): string | null {
  const partes: string[] = [];
  if (p.asignaciones > 0)
    partes.push(
      `${p.asignaciones} ${p.asignaciones === 1 ? "asignación" : "asignaciones"}`,
    );
  if (p.encuestas > 0)
    partes.push(
      `${p.encuestas} ${p.encuestas === 1 ? "encuesta" : "encuestas"}`,
    );
  return partes.length > 0 ? `En uso en ${partes.join(" y ")}` : null;
}

async function ListaPlanillas() {
  const planillas = await listarMisPlanillas();

  if (planillas.length === 0)
    return (
      <div className="bg-card text-muted-foreground flex min-h-40 items-center justify-center rounded-xl border border-dashed p-8 text-center">
        Todavía no tienes planillas propias. Copia una para ajustar sus bloques.
      </div>
    );

  return (
    <ul className="grid content-start gap-4 sm:grid-cols-2">
      {planillas.map((p) => (
        <li key={p.id}>
          <Link
            href={`/planillas/${p.id}`}
            className="bg-card hover:border-primary focus-visible:outline-ring flex h-full flex-col gap-3 rounded-xl border p-5 transition-colors focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            <h2 className="text-lg leading-snug font-bold break-words">
              {p.nombre}
            </h2>
            <p className="text-muted-foreground mt-auto flex items-center gap-1.5 text-sm">
              <CalendarRange className="size-4" aria-hidden />
              {p.bloques === 1 ? "1 bloque" : `${p.bloques} bloques`}
            </p>
            <p className="text-muted-foreground -mt-2 text-sm">
              {usos(p) ?? "Sin usar"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ListaCargando() {
  return (
    <ul
      aria-busy="true"
      aria-label="Cargando planillas"
      className="grid content-start gap-4 sm:grid-cols-2"
    >
      {[0, 1].map((i) => (
        <li
          key={i}
          className="bg-card h-32 animate-pulse rounded-xl border motion-reduce:animate-none"
        />
      ))}
    </ul>
  );
}
