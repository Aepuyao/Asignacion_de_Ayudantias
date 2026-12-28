import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { cn } from "cn";
import { calcularCobertura } from "@/lib/generacion/cobertura";

interface Props {
  idAsignacion: string;
  cuposCubiertos: number;
  cuposTotales: number;
  guardada: boolean;
  /** Página donde se muestra: cambia adónde llevan los enlaces. */
  pagina: "horarios" | "resultados";
}

/**
 * Porcentaje de cupos cubiertos, con barra. Al 100 % avisa que la asignación
 * está completa. Se usa en Horarios y Resultados.
 */
export function IndicadorCobertura({
  idAsignacion,
  cuposCubiertos,
  cuposTotales,
  guardada,
  pagina,
}: Props) {
  const c = calcularCobertura(cuposCubiertos, cuposTotales);
  const resultados = `/asignaciones/${idAsignacion}/resultados`;

  if (c.sinCupos)
    return (
      <p className="text-muted-foreground">
        {pagina === "horarios"
          ? "Agrega horarios en la grilla para empezar. La asignación se arma sola mientras los participantes marcan su disponibilidad."
          : "Agrega horarios para empezar."}
      </p>
    );

  const enlace =
    "text-primary font-semibold underline-offset-4 hover:underline";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[28px] leading-none font-bold tabular-nums">
          {c.porcentaje} %
        </span>
        <span className="text-muted-foreground">
          <span className="text-foreground font-semibold tabular-nums">
            {c.cubiertos} de {c.totales}
          </span>{" "}
          cupos cubiertos
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Cupos cubiertos"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={c.porcentaje}
        aria-valuetext={`${c.porcentaje} %, ${c.cubiertos} de ${c.totales} cupos cubiertos`}
        className="bg-muted h-3 overflow-hidden rounded-full border"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none",
            c.completa ? "bg-primary" : "bg-warning",
          )}
          style={{ width: `${c.porcentaje}%` }}
        />
      </div>

      {c.completa ? (
        <div
          role="status"
          className="border-primary/40 bg-primary/10 flex items-start gap-2 rounded-lg border px-4 py-3"
        >
          <CircleCheck
            className="text-primary mt-0.5 size-5 shrink-0"
            aria-hidden
          />
          <p>
            <strong>Asignación completa:</strong> todos los cupos están
            cubiertos.
            {!guardada &&
              (pagina === "horarios" ? (
                <>
                  {" "}
                  <Link href={resultados} className={enlace}>
                    Guárdala en Resultados
                  </Link>{" "}
                  para que los participantes vean sus horarios.
                </>
              ) : (
                " Guárdala para que los participantes vean sus horarios."
              ))}
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {c.faltan === 1
            ? "Falta 1 cupo por cubrir."
            : `Faltan ${c.faltan} cupos por cubrir.`}{" "}
          {pagina === "horarios" ? (
            <>
              En{" "}
              <Link href={resultados} className={enlace}>
                Resultados
              </Link>{" "}
              puedes generar un reporte con planes para completarla
              {!guardada && " y guardarla cuando estés conforme"}.
            </>
          ) : (
            "Más abajo puedes generar un reporte con planes para completarla."
          )}
        </p>
      )}
    </div>
  );
}
