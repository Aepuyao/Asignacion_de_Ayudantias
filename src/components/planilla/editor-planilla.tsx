"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import { Confirmar } from "@/components/confirmar";
import { GrillaHoraria, LeyendaGrilla } from "@/components/grilla-horaria";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Bloque } from "@/lib/asignaciones/datos";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import {
  eliminarBloque,
  guardarBloque,
  type EstadoBloque,
} from "@/lib/planillas/acciones";
import {
  DIAS,
  describirUso,
  LARGO_MAXIMO_ETIQUETA_BLOQUE,
  normalizarHora,
  SIN_USO,
  type UsoBloque,
} from "@/lib/planillas/validacion";

interface Props {
  idPlanilla: string;
  bloques: Bloque[];
  uso: Record<string, UsoBloque>;
}

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** "nuevo": se está agregando un bloque; si no, el id del bloque elegido. */
type Eleccion = "nuevo" | string | null;

/** Grilla de una planilla propia (B05) y panel para editar sus bloques. */
export function EditorPlanilla({ idPlanilla, bloques, uso }: Props) {
  const [eleccion, setEleccion] = useState<Eleccion>(null);
  const panel = useRef<HTMLElement>(null);
  const usoDe = (id: string) => uso[id] ?? SIN_USO;
  const elegido =
    eleccion && eleccion !== "nuevo"
      ? (bloques.find((b) => b.id === eleccion) ?? null)
      : null;
  const conHorarios = bloques.filter((b) => usoDe(b.id).horarios > 0).length;

  function elegir(e: Eleccion) {
    setEleccion(e);
    // En pantallas angostas el panel queda bajo la grilla: llevarlo a la vista.
    if (matchMedia("(max-width: 1023px)").matches)
      requestAnimationFrame(() =>
        panel.current?.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        }),
      );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LeyendaGrilla
            items={[
              { muestra: "normal", texto: "Se puede editar" },
              { muestra: "exito", texto: "Con horarios: solo la etiqueta" },
            ]}
          />
          <Button
            type="button"
            onClick={() => elegir("nuevo")}
            className="h-11 px-4 text-base"
          >
            <Plus aria-hidden />
            Agregar bloque
          </Button>
        </div>
        <p role="status" className="font-semibold">
          {plural(bloques.length, "bloque", "bloques")}
          {conHorarios > 0 && (
            <span className="text-muted-foreground font-normal">
              {" "}
              · {conHorarios} con horarios
            </span>
          )}
        </p>
        <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
          {bloques.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">
              La planilla no tiene bloques. Agrega el primero con{" "}
              <strong>Agregar bloque</strong>.
            </p>
          ) : (
            <GrillaHoraria
              titulo="Bloques de la planilla"
              bloques={bloques}
              onActivar={(b) => elegir(b.id)}
              estado={(b) => {
                const u = usoDe(b.id);
                return {
                  resaltada: b.id === eleccion,
                  ...(u.horarios > 0 && {
                    tono: "exito" as const,
                    texto: plural(u.horarios, "horario", "horarios"),
                  }),
                };
              }}
            />
          )}
        </div>
      </div>

      <aside
        ref={panel}
        aria-label="Bloque"
        className="bg-card flex h-fit scroll-mt-4 flex-col gap-5 rounded-xl border p-5 lg:sticky lg:top-4"
      >
        {eleccion === "nuevo" ? (
          <PanelBloque
            key="nuevo"
            idPlanilla={idPlanilla}
            uso={SIN_USO}
            alTerminar={() => setEleccion(null)}
          />
        ) : elegido ? (
          <PanelBloque
            key={elegido.id}
            idPlanilla={idPlanilla}
            bloque={elegido}
            uso={usoDe(elegido.id)}
            alTerminar={() => setEleccion(null)}
          />
        ) : (
          <p className="text-muted-foreground">
            Haz clic en un bloque de la grilla para editarlo, o agrega uno
            nuevo.
          </p>
        )}
      </aside>
    </div>
  );
}

function PanelBloque({
  idPlanilla,
  bloque,
  uso,
  alTerminar,
}: {
  idPlanilla: string;
  /** Sin bloque, el panel agrega uno nuevo. */
  bloque?: Bloque;
  uso: UsoBloque;
  alTerminar: () => void;
}) {
  const [estado, enviar, pendiente] = useActionState(
    async (anterior: EstadoBloque, formulario: FormData) => {
      const r = await guardarBloque(anterior, formulario);
      if (r.ok) alTerminar();
      return r;
    },
    {},
  );
  const id = useId();
  const soloEtiqueta = uso.horarios > 0;
  const afectado = describirUso(uso);
  const v = estado.valores;
  const dia = v?.dia ?? String(bloque?.dia ?? 1);
  const error = (campo: keyof NonNullable<EstadoBloque["errores"]>) =>
    estado.errores?.[campo];

  return (
    <>
      <div>
        <h2 className="text-lg font-bold">
          {bloque
            ? `${NOMBRE_DIA[bloque.dia]}, ${rangoHoras(bloque.horaInicio, bloque.horaTermino)}`
            : "Agregar bloque"}
        </h2>
        {bloque && (
          <p className="text-muted-foreground text-sm">
            {soloEtiqueta
              ? `${plural(uso.horarios, "horario lo usa", "horarios lo usan")}: solo puedes cambiar su etiqueta.`
              : afectado
                ? `Tiene ${afectado}.`
                : "Nadie lo usa todavía."}
          </p>
        )}
      </div>

      <form action={enviar} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="planilla" value={idPlanilla} />
        {bloque && <input type="hidden" name="bloque" value={bloque.id} />}
        {estado.confirmar && (
          <input type="hidden" name="confirmado" value="1" />
        )}
        {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
        {estado.confirmar && (
          <Aviso tipo="aviso">
            Este bloque tiene {estado.confirmar}. Si cambias su día o sus horas,
            esas respuestas quedan en el horario nuevo. Revisa el cambio y
            guarda de nuevo para confirmar.
          </Aviso>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-dia`} className="text-sm font-medium">
            Día
          </label>
          {soloEtiqueta && <input type="hidden" name="dia" value={dia} />}
          <select
            id={`${id}-dia`}
            name={soloEtiqueta ? undefined : "dia"}
            defaultValue={dia}
            disabled={soloEtiqueta}
            aria-invalid={error("dia") ? true : undefined}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-11 rounded-md border px-3 text-base outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {DIAS.map((d) => (
              <option key={d} value={d}>
                {NOMBRE_DIA[d]}
              </option>
            ))}
          </select>
          {error("dia") && (
            <p className="text-destructive text-sm">{error("dia")}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <CampoHora
            etiqueta="Inicio"
            name="horaInicio"
            valor={v?.horaInicio ?? normalizarHora(bloque?.horaInicio) ?? ""}
            soloLectura={soloEtiqueta}
          />
          <CampoHora
            etiqueta="Término"
            name="horaTermino"
            valor={v?.horaTermino ?? normalizarHora(bloque?.horaTermino) ?? ""}
            soloLectura={soloEtiqueta}
          />
        </div>
        {(error("horaInicio") || error("horaTermino")) && (
          <p role="alert" className="text-destructive -mt-2 text-sm">
            {error("horaInicio") ?? error("horaTermino")}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-etiqueta`} className="text-sm font-medium">
            Etiqueta{" "}
            <span className="text-muted-foreground font-normal">
              (opcional)
            </span>
          </label>
          <Input
            id={`${id}-etiqueta`}
            name="etiqueta"
            maxLength={LARGO_MAXIMO_ETIQUETA_BLOQUE}
            placeholder="1-2"
            defaultValue={v?.etiqueta ?? bloque?.etiqueta ?? ""}
            aria-invalid={error("etiqueta") ? true : undefined}
            className="h-11 px-3 text-base md:text-base"
          />
          {error("etiqueta") && (
            <p className="text-destructive text-sm">{error("etiqueta")}</p>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            type="submit"
            disabled={pendiente}
            className="h-11 flex-1 px-4 text-base"
          >
            {pendiente
              ? "Guardando…"
              : estado.confirmar
                ? "Guardar de todos modos"
                : bloque
                  ? "Guardar"
                  : "Agregar bloque"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={alTerminar}
            className="h-11 px-4 text-base"
          >
            Cancelar
          </Button>
        </div>
      </form>

      {bloque && !soloEtiqueta && (
        <Confirmar
          disparador={
            <>
              <Trash2 aria-hidden />
              Borrar bloque
            </>
          }
          titulo="¿Borrar el bloque?"
          descripcion={
            <>
              Se borrará el bloque del {NOMBRE_DIA[bloque.dia].toLowerCase()}{" "}
              {rangoHoras(bloque.horaInicio, bloque.horaTermino)}
              {afectado ? (
                <>
                  {" "}
                  junto con sus <strong>{afectado}</strong>. Quienes lo marcaron
                  no recibirán aviso.
                </>
              ) : (
                ". Nadie lo usa todavía."
              )}
            </>
          }
          confirmar="Borrar bloque"
          confirmando="Borrando…"
          accion={eliminarBloque}
          campos={{ planilla: idPlanilla, bloque: bloque.id }}
          variante="ghost"
          className="text-destructive h-11 self-start px-3 text-base"
        />
      )}
    </>
  );
}

function CampoHora({
  etiqueta,
  name,
  valor,
  soloLectura,
}: {
  etiqueta: string;
  name: string;
  valor: string;
  soloLectura: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </label>
      <Input
        id={id}
        name={name}
        type="time"
        required
        defaultValue={valor}
        readOnly={soloLectura}
        aria-readonly={soloLectura || undefined}
        className="h-11 px-3 text-base tabular-nums read-only:cursor-not-allowed read-only:opacity-60 md:text-base"
      />
    </div>
  );
}
