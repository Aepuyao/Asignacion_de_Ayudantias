import Link from "next/link";
import { LogOut, Pencil } from "lucide-react";
import { cn } from "cn";
import { Confirmar } from "@/components/confirmar";
import { EtiquetaRol } from "@/components/etiqueta-rol";
import { RutaNavegacion } from "@/components/ruta-navegacion";
import { buttonVariants } from "@/components/ui/button";
import { salirDeAsignacion } from "@/lib/asignaciones/acciones";
import type { DetalleAsignacion } from "@/lib/asignaciones/datos";

export type Pestana =
  | "horarios"
  | "postulantes"
  | "resultados"
  | "disponibilidad"
  | "mis-ayudantias";

type ListaPestanas = { id: Pestana; texto: string; ruta: string }[];

const PESTANAS_ENCARGADO: ListaPestanas = [
  { id: "horarios", texto: "Horarios", ruta: "" },
  { id: "postulantes", texto: "Postulantes", ruta: "/postulantes" },
  { id: "resultados", texto: "Resultados", ruta: "/resultados" },
];

const PESTANAS_PARTICIPANTE: ListaPestanas = [
  { id: "disponibilidad", texto: "Disponibilidad", ruta: "" },
  { id: "mis-ayudantias", texto: "Tus ayudantías", ruta: "/resultados" },
];

/**
 * Ruta, título, acción principal y las pestañas de la asignación, que
 * dependen del rol.
 */
export function EncabezadoAsignacion({
  asignacion,
  pestana,
  descripcion,
}: {
  asignacion: DetalleAsignacion;
  pestana?: Pestana;
  descripcion?: React.ReactNode;
}) {
  const encargado = asignacion.rol === "encargado";
  return (
    <>
      <RutaNavegacion
        pasos={[
          { texto: "Mis asignaciones", href: "/asignaciones" },
          { texto: asignacion.nombre },
        ]}
      />
      <div className="mb-6 flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <EtiquetaRol rol={asignacion.rol} />
          <h1 className="text-[28px] leading-tight font-bold break-words sm:text-[32px]">
            {asignacion.nombre}
          </h1>
          <p className="text-muted-foreground">
            {descripcion ??
              (encargado
                ? `Planilla ${asignacion.planilla}`
                : `Encargado: ${asignacion.encargado.nombre || asignacion.encargado.email}`)}
          </p>
        </div>
        {encargado ? (
          <Link
            href={`/asignaciones/${asignacion.id}/editar`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 px-4 text-base",
            )}
          >
            <Pencil aria-hidden />
            Editar
          </Link>
        ) : (
          <Confirmar
            disparador={
              <>
                <LogOut aria-hidden />
                Salir
              </>
            }
            titulo="¿Salir de la asignación?"
            descripcion={
              <>
                Dejarás de participar en <strong>{asignacion.nombre}</strong> y
                se borrará tu disponibilidad. Para volver necesitarás el código
                otra vez.
              </>
            }
            confirmar="Salir de la asignación"
            confirmando="Saliendo…"
            accion={salirDeAsignacion}
            campos={{ id: asignacion.id }}
            className="h-11 px-4 text-base"
          />
        )}
      </div>

      {pestana && (
        <nav
          aria-label="Secciones de la asignación"
          className="mb-8 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--border)]"
        >
          <ul className="flex gap-1 whitespace-nowrap">
            {(encargado ? PESTANAS_ENCARGADO : PESTANAS_PARTICIPANTE).map(
              (p) => (
                <li key={p.id}>
                  <Link
                    href={`/asignaciones/${asignacion.id}${p.ruta}`}
                    aria-current={p.id === pestana ? "page" : undefined}
                    className={cn(
                      "focus-visible:outline-ring inline-flex h-11 items-center border-b-2 px-4 font-semibold focus-visible:outline-3 focus-visible:-outline-offset-2",
                      p.id === pestana
                        ? "border-primary text-foreground"
                        : "text-muted-foreground hover:text-foreground border-transparent",
                    )}
                  >
                    {p.texto}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
    </>
  );
}

export function CargandoAsignacion() {
  return (
    <div aria-busy="true" aria-label="Cargando asignación">
      <div className="bg-muted mb-3 h-4 w-48 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-muted mb-8 h-10 w-72 animate-pulse rounded motion-reduce:animate-none" />
      <div className="bg-card h-64 animate-pulse rounded-xl border motion-reduce:animate-none" />
    </div>
  );
}
