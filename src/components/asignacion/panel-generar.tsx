"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Aviso } from "@/components/aviso";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  generarAsignacion,
  type EstadoGenerar,
} from "@/lib/generacion/acciones";
import type { EstadoGeneracion } from "@/lib/generacion/datos";

interface Props {
  idAsignacion: string;
  estado: EstadoGeneracion;
  /** Fecha de la última generación ya formateada. */
  generadaEn: string | null;
  hayHorarios: boolean;
  /** Después de generar, ir a la pestaña Resultados. */
  irAResultados?: boolean;
}

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/**
 * Generar la asignación con un clic. La primera vez genera directo; después
 * pide confirmación porque reemplaza el resultado automático.
 */
export function PanelGenerar({
  idAsignacion,
  estado,
  generadaEn,
  hayHorarios,
  irAResultados = false,
}: Props) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [resultado, accion] = useActionState(
    async (anterior: EstadoGenerar, formulario: FormData) => {
      const r = await generarAsignacion(anterior, formulario);
      setConfirmando(false);
      if (r.ok && irAResultados)
        router.push(`/asignaciones/${idAsignacion}/resultados`);
      return r;
    },
    {},
  );

  const generada = estado.generadaEn !== null;
  const faltan = estado.cuposTotales - estado.cuposCubiertos;

  return (
    <section className="bg-card mb-6 flex flex-col gap-4 rounded-xl border p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-64">
          {generada ? (
            <>
              <p className="font-semibold">
                {estado.cuposCubiertos} de {estado.cuposTotales}{" "}
                <span className="text-muted-foreground font-normal">
                  cupos cubiertos
                </span>
              </p>
              <p className="text-muted-foreground text-sm">
                Generada el {generadaEn}
                {estado.manuales > 0 &&
                  ` · ${plural(estado.manuales, "ajuste manual", "ajustes manuales")}`}
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">
                Asignación sin generar
                {estado.cuposTotales > 0 &&
                  ` · ${estado.cuposCubiertos} de ${estado.cuposTotales} cupos cubiertos`}
              </p>
              <p className="text-muted-foreground text-sm">
                La asignación se arma sola mientras los participantes marcan su
                disponibilidad. Cuando estés conforme, genérala: los
                participantes verán sus horarios.
              </p>
            </>
          )}
        </div>
        {generada ? (
          <Button
            type="button"
            variant="outline"
            disabled={!hayHorarios}
            onClick={() => setConfirmando(true)}
            className="h-[46px] px-5 text-base"
          >
            <Sparkles aria-hidden />
            Volver a generar
          </Button>
        ) : (
          <form action={accion}>
            <input type="hidden" name="asignacion" value={idAsignacion} />
            <BotonEnviar
              texto="Generar asignación"
              enviando="Generando…"
              deshabilitado={!hayHorarios}
            />
          </form>
        )}
      </div>

      {!hayHorarios && (
        <p className="text-muted-foreground text-sm">
          Agrega al menos un horario para poder generar la asignación.
        </p>
      )}
      {generada && estado.cambiosDespues > 0 && (
        <Aviso tipo="aviso">
          {estado.cambiosDespues === 1
            ? "1 participante cambió su disponibilidad"
            : `${estado.cambiosDespues} participantes cambiaron su disponibilidad`}{" "}
          después de generar. La asignación ya considera esos cambios sin
          quitarle ayudantías a nadie.
        </Aviso>
      )}
      {faltan > 0 && (
        <p className="text-muted-foreground text-sm">
          {faltan === 1
            ? "Queda 1 cupo sin cubrir."
            : `Quedan ${faltan} cupos sin cubrir.`}{" "}
          {irAResultados ? (
            <>
              En{" "}
              <Link
                href={`/asignaciones/${idAsignacion}/resultados`}
                className="text-primary font-semibold underline-offset-4 hover:underline"
              >
                Resultados
              </Link>{" "}
              tienes propuestas para completarla.
            </>
          ) : (
            "Más abajo tienes propuestas para completarla."
          )}
        </p>
      )}
      {resultado.error && <Aviso>{resultado.error}</Aviso>}

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent className="data-[size=default]:sm:max-w-md">
          <form action={accion} className="contents">
            <input type="hidden" name="asignacion" value={idAsignacion} />
            <AlertDialogHeader>
              <AlertDialogTitle className="text-lg font-bold">
                ¿Volver a generar la asignación?
              </AlertDialogTitle>
              <AlertDialogDescription render={<div />} className="text-base">
                <ul className="mt-1 list-disc space-y-1 pl-5 text-left">
                  <li>
                    Se recalcula a partir de la asignación actual: nadie pierde
                    las ayudantías que ya tiene.
                  </li>
                  <li>Los cupos que ajustaste a mano se mantienen.</li>
                  <li>Los participantes verán el resultado nuevo.</li>
                </ul>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4 text-base">
                Cancelar
              </AlertDialogCancel>
              <BotonEnviar texto="Volver a generar" enviando="Generando…" />
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function BotonEnviar({
  texto,
  enviando,
  deshabilitado,
}: {
  texto: string;
  enviando: string;
  deshabilitado?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending || deshabilitado}
      className="h-[46px] px-5 text-base"
    >
      <Sparkles aria-hidden />
      {pending ? enviando : texto}
    </Button>
  );
}
