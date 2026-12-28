"use client";

import { Download, Save } from "lucide-react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { cn } from "cn";
import { Aviso } from "@/components/aviso";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  guardarAsignacion,
  type EstadoGuardar,
} from "@/lib/generacion/acciones";

interface Props {
  idAsignacion: string;
  /** Fecha del último guardado ya formateada, o null si no se ha guardado. */
  guardadaEn: string | null;
  hayHorarios: boolean;
  /** Participantes que cambiaron su disponibilidad después de guardar. */
  cambiosDespues: number;
  /** Indicador de cobertura, armado en el servidor. */
  children: React.ReactNode;
}

/** Descarga el PDF sin salir de la página. */
function descargar(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = "";
  document.body.append(a);
  a.click();
  a.remove();
}

/**
 * Cobertura y Guardar asignación (Resultados). Guardar publica la asignación
 * a los participantes y descarga el PDF; la asignación sigue ajustándose
 * sola después.
 */
export function PanelGuardar({
  idAsignacion,
  guardadaEn,
  hayHorarios,
  cambiosDespues,
  children,
}: Props) {
  const urlPdf = `/asignaciones/${idAsignacion}/resultados/pdf`;
  const [resultado, accion] = useActionState(
    async (anterior: EstadoGuardar, formulario: FormData) => {
      const r = await guardarAsignacion(anterior, formulario);
      if (r.ok) descargar(urlPdf);
      return r;
    },
    {},
  );
  const guardada = guardadaEn !== null;

  return (
    <section
      aria-label="Estado de la asignación"
      className="bg-card mb-6 flex flex-col gap-5 rounded-xl border p-5"
    >
      {children}

      <div className="flex flex-wrap items-center gap-4 border-t pt-4">
        <div className="min-w-0 flex-1 basis-64">
          <p className="font-semibold">
            {guardada ? `Guardada el ${guardadaEn}` : "Sin guardar"}
          </p>
          <p className="text-muted-foreground text-sm">
            {guardada
              ? "Los participantes ven sus horarios. La asignación sigue ajustándose sola sin quitarle ayudantías a nadie."
              : "Es tentativa: los participantes todavía no ven sus horarios. Guárdala cuando estés conforme; también se descarga en PDF."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={hayHorarios ? urlPdf : undefined}
            download
            aria-disabled={!hayHorarios || undefined}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-[46px] px-4 text-base",
              !hayHorarios && "pointer-events-none opacity-50",
            )}
          >
            <Download aria-hidden />
            Descargar PDF
          </a>
          <form action={accion}>
            <input type="hidden" name="asignacion" value={idAsignacion} />
            <BotonGuardar
              texto={guardada ? "Guardar de nuevo" : "Guardar asignación"}
              deshabilitado={!hayHorarios}
            />
          </form>
        </div>
      </div>

      {guardada && cambiosDespues > 0 && (
        <Aviso tipo="aviso">
          {cambiosDespues === 1
            ? "1 participante cambió su disponibilidad"
            : `${cambiosDespues} participantes cambiaron su disponibilidad`}{" "}
          después de guardar. La asignación ya considera esos cambios sin
          quitarle ayudantías a nadie.
        </Aviso>
      )}
      {resultado.ok && (
        <Aviso tipo="exito">
          Asignación guardada. El PDF se está descargando.
        </Aviso>
      )}
      {resultado.error && <Aviso>{resultado.error}</Aviso>}
    </section>
  );
}

function BotonGuardar({
  texto,
  deshabilitado,
}: {
  texto: string;
  deshabilitado: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending || deshabilitado}
      className="h-[46px] px-5 text-base"
    >
      <Save aria-hidden />
      {pending ? "Guardando…" : texto}
    </Button>
  );
}
