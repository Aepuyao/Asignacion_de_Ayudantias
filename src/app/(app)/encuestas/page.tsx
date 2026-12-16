import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MessageSquareText, Plus } from "lucide-react";
import { cn } from "cn";
import { EstadoEncuesta } from "@/components/encuesta/estado-encuesta";
import { buttonVariants } from "@/components/ui/button";
import { listarEncuestas } from "@/lib/encuestas/datos";

export const metadata: Metadata = { title: "Mis encuestas · Ayudantías" };

export default function PaginaEncuestas() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Mis encuestas
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Pregúntales a tus alumnos en qué bloques pueden ir a ayudantía.
        Responden con un enlace, sin crear cuenta.
      </p>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <Suspense fallback={<ListaCargando />}>
          <ListaEncuestas />
        </Suspense>
        <aside>
          <section className="bg-card rounded-xl border p-5">
            <h2 className="text-lg font-bold">Crear una encuesta</h2>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">
              Elige la planilla de bloques y comparte el enlace con tus alumnos.
            </p>
            <Link
              href="/encuestas/nueva"
              className={cn(buttonVariants(), "h-[46px] w-full text-base")}
            >
              <Plus aria-hidden />
              Crear encuesta
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

async function ListaEncuestas() {
  const encuestas = await listarEncuestas();

  if (encuestas.length === 0)
    return (
      <div className="bg-card text-muted-foreground flex min-h-40 items-center justify-center rounded-xl border border-dashed p-8 text-center">
        Todavía no tienes encuestas. Crea una para saber cuándo pueden tus
        alumnos.
      </div>
    );

  return (
    <ul className="grid content-start gap-4 sm:grid-cols-2">
      {encuestas.map((e) => (
        <li key={e.id}>
          <Link
            href={`/encuestas/${e.id}`}
            className="bg-card hover:border-primary focus-visible:outline-ring flex h-full flex-col gap-3 rounded-xl border p-5 transition-colors focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            <EstadoEncuesta abierta={e.abierta} />
            <h2 className="text-lg leading-snug font-bold break-words">
              {e.nombre}
            </h2>
            <p className="text-muted-foreground mt-auto flex items-center gap-1.5 text-sm">
              <MessageSquareText className="size-4" aria-hidden />
              {e.respuestas === 1
                ? "1 respuesta"
                : `${e.respuestas} respuestas`}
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
      aria-label="Cargando encuestas"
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
