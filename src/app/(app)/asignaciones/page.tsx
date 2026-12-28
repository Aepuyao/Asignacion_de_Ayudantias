import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Users } from "lucide-react";
import { cn } from "cn";
import { EtiquetaRol } from "@/components/etiqueta-rol";
import { FormularioUnirse } from "@/components/formulario-unirse";
import { buttonVariants } from "@/components/ui/button";
import { listarAsignaciones } from "@/lib/asignaciones/datos";

export const metadata: Metadata = { title: "Mis asignaciones · Ayudantías" };

export default function PaginaAsignaciones() {
  return (
    <>
      <h1 className="text-[28px] leading-tight font-bold sm:text-[32px]">
        Mis asignaciones
      </h1>
      <p className="text-muted-foreground mt-2 mb-8">
        Las asignaciones que administras como encargado y aquellas en que
        participas.
      </p>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <Suspense fallback={<ListaCargando />}>
          <ListaAsignaciones />
        </Suspense>
        <aside className="flex flex-col gap-4">
          <section className="bg-card rounded-xl border p-5">
            <h2 className="text-lg font-bold">Crear una asignación</h2>
            <p className="text-muted-foreground mt-1 mb-4 text-sm">
              Define los horarios y comparte el código con los ayudantes.
            </p>
            <Link
              href="/asignaciones/nueva"
              className={cn(buttonVariants(), "h-[46px] w-full text-base")}
            >
              <Plus aria-hidden />
              Crear asignación
            </Link>
          </section>
          <section className="bg-card rounded-xl border p-5">
            <h2 className="mb-3 text-lg font-bold">Unirte con un código</h2>
            <FormularioUnirse />
          </section>
        </aside>
      </div>
    </>
  );
}

async function ListaAsignaciones() {
  const asignaciones = await listarAsignaciones();

  if (asignaciones.length === 0)
    return (
      <div className="bg-card text-muted-foreground flex min-h-40 items-center justify-center rounded-xl border border-dashed p-8 text-center">
        Todavía no tienes asignaciones. Crea una o únete con el código que te
        dio el encargado.
      </div>
    );

  return (
    <ul className="grid content-start gap-4 sm:grid-cols-2">
      {asignaciones.map((a) => (
        <li key={a.id}>
          <Link
            href={`/asignaciones/${a.id}`}
            className="bg-card hover:border-primary focus-visible:outline-ring flex h-full flex-col gap-3 rounded-xl border p-5 transition-colors focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            <EtiquetaRol rol={a.rol} />
            <h2 className="text-lg leading-snug font-bold">{a.nombre}</h2>
            <p className="text-muted-foreground text-sm">
              {a.generadaEn ? (
                <span className="text-primary font-semibold">
                  {a.rol === "encargado"
                    ? "Asignación guardada"
                    : "Ya tienes resultado"}
                </span>
              ) : a.rol === "encargado" ? (
                "Sin guardar"
              ) : (
                "Aún sin resultados"
              )}
            </p>
            <p className="text-muted-foreground mt-auto text-sm">
              {a.rol === "encargado" ? (
                <span className="flex items-center gap-1.5">
                  <Users className="size-4" aria-hidden />
                  {a.participantes === 1
                    ? "1 participante"
                    : `${a.participantes} participantes`}
                </span>
              ) : (
                <>Encargado: {a.encargado.nombre || a.encargado.email}</>
              )}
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
      aria-label="Cargando asignaciones"
      className="grid content-start gap-4 sm:grid-cols-2"
    >
      {[0, 1].map((i) => (
        <li
          key={i}
          className="bg-card h-36 animate-pulse rounded-xl border motion-reduce:animate-none"
        />
      ))}
    </ul>
  );
}
