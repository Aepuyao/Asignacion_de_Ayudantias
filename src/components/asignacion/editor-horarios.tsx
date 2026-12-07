"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useActionState, useId, useMemo, useRef, useState } from "react";
import { Aviso } from "@/components/aviso";
import { Confirmar } from "@/components/confirmar";
import { GrillaHoraria, LeyendaGrilla } from "@/components/grilla-horaria";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Bloque } from "@/lib/asignaciones/datos";
import { NOMBRE_DIA, rangoHoras } from "@/lib/grilla";
import {
  crearHorario,
  editarHorario,
  eliminarHorario,
  type EstadoHorario,
} from "@/lib/horarios/acciones";
import type { Horario } from "@/lib/horarios/datos";
import {
  LARGO_MAXIMO_ETIQUETA,
  MAXIMO_AYUDANTES,
  postulantesSuficientes,
  type ResumenBloque,
} from "@/lib/horarios/validacion";

interface Props {
  idAsignacion: string;
  bloques: Bloque[];
  horarios: Horario[];
  postulantesPorBloque: Record<string, number>;
}

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** Pestaña Horarios del encargado: grilla y panel del bloque elegido. */
export function EditorHorarios({
  idAsignacion,
  bloques,
  horarios,
  postulantesPorBloque,
}: Props) {
  const [idElegido, setIdElegido] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);

  const porBloque = useMemo(() => {
    const mapa = new Map<string, Horario[]>();
    for (const h of horarios)
      mapa.set(h.idBloque, [...(mapa.get(h.idBloque) ?? []), h]);
    return mapa;
  }, [horarios]);

  const resumen = (idBloque: string): ResumenBloque => {
    const lista = porBloque.get(idBloque) ?? [];
    return {
      horarios: lista.length,
      cupos: lista.reduce((suma, h) => suma + h.cantAyudantes, 0),
      postulantes: postulantesPorBloque[idBloque] ?? 0,
    };
  };

  const conHorarios = bloques.filter((b) => porBloque.has(b.id));
  const suficientes = conHorarios.filter((b) =>
    postulantesSuficientes(resumen(b.id)),
  ).length;
  const cuposTotales = horarios.reduce((s, h) => s + h.cantAyudantes, 0);
  const elegido = bloques.find((b) => b.id === idElegido) ?? null;

  function elegir(bloque: Bloque) {
    setIdElegido(bloque.id);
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
        <LeyendaGrilla
          items={[
            { muestra: "normal", texto: "Sin horario" },
            { muestra: "exito", texto: "Postulantes suficientes" },
            { muestra: "aviso", texto: "Faltan postulantes" },
            { muestra: "libre", texto: "Bloque libre" },
          ]}
        />
        <p role="status" className="font-semibold">
          {conHorarios.length === 0 ? (
            <span className="text-muted-foreground font-normal">
              Todavía no hay horarios.
            </span>
          ) : (
            <>
              {suficientes} de {conHorarios.length}{" "}
              <span className="text-muted-foreground font-normal">
                bloques con horarios tienen postulantes suficientes ·{" "}
                {plural(horarios.length, "horario", "horarios")} ·{" "}
                {plural(cuposTotales, "cupo", "cupos")}
              </span>
            </>
          )}
        </p>
        <div className="bg-card overflow-x-auto rounded-xl border p-4 sm:p-5">
          <GrillaHoraria
            titulo="Bloques de la planilla"
            bloques={bloques}
            onActivar={elegir}
            estado={(b) => {
              const r = resumen(b.id);
              const resaltada = b.id === idElegido;
              if (r.horarios === 0) return { resaltada };
              return {
                resaltada,
                tono: postulantesSuficientes(r) ? "exito" : "aviso",
                texto: `${plural(r.horarios, "horario", "horarios")} · ${plural(r.cupos, "cupo", "cupos")}`,
              };
            }}
          />
        </div>
      </div>

      <aside
        ref={panel}
        aria-label="Horarios del bloque"
        className="bg-card flex h-fit scroll-mt-4 flex-col gap-5 rounded-xl border p-5 lg:sticky lg:top-4"
      >
        {elegido ? (
          <PanelBloque
            key={elegido.id}
            idAsignacion={idAsignacion}
            bloque={elegido}
            horarios={porBloque.get(elegido.id) ?? []}
            resumen={resumen(elegido.id)}
          />
        ) : (
          <p className="text-muted-foreground">
            Haz clic en un bloque de la grilla para crear o editar sus horarios.
          </p>
        )}
      </aside>
    </div>
  );
}

function PanelBloque({
  idAsignacion,
  bloque,
  horarios,
  resumen,
}: {
  idAsignacion: string;
  bloque: Bloque;
  horarios: Horario[];
  resumen: ResumenBloque;
}) {
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <>
      <div>
        <h2 className="text-lg font-bold">
          {NOMBRE_DIA[bloque.dia]},{" "}
          {rangoHoras(bloque.horaInicio, bloque.horaTermino)}
        </h2>
        <p className="text-muted-foreground text-sm">
          {bloque.etiqueta && <>Bloque {bloque.etiqueta} · </>}
          {plural(resumen.postulantes, "postulante", "postulantes")}
          {resumen.horarios > 0 &&
            ` para ${plural(resumen.cupos, "cupo", "cupos")}`}
        </p>
      </div>

      {horarios.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {horarios.map((h) =>
            editando === h.id ? (
              <li key={h.id} className="p-3">
                <FormularioHorario
                  accion={editarHorario}
                  campos={{ horario: h.id }}
                  etiqueta={h.etiqueta ?? ""}
                  cantAyudantes={h.cantAyudantes}
                  enviar="Guardar"
                  enviando="Guardando…"
                  alGuardar={() => setEditando(null)}
                  alCancelar={() => setEditando(null)}
                />
              </li>
            ) : (
              <li key={h.id} className="flex items-center gap-2 py-2 pr-2 pl-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {h.etiqueta ?? (
                      <span className="text-muted-foreground italic">
                        Sin etiqueta
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {plural(h.cantAyudantes, "ayudante", "ayudantes")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11"
                  aria-label={`Editar ${h.etiqueta ?? "horario sin etiqueta"}`}
                  onClick={() => setEditando(h.id)}
                >
                  <Pencil aria-hidden />
                </Button>
                <Confirmar
                  disparador={
                    <>
                      <Trash2 aria-hidden />
                      <span className="sr-only">
                        Eliminar {h.etiqueta ?? "horario sin etiqueta"}
                      </span>
                    </>
                  }
                  titulo="¿Eliminar el horario?"
                  descripcion={
                    <>
                      Se borrará{" "}
                      <strong>{h.etiqueta ?? "el horario sin etiqueta"}</strong>{" "}
                      del {NOMBRE_DIA[bloque.dia].toLowerCase()}{" "}
                      {rangoHoras(bloque.horaInicio, bloque.horaTermino)}, junto
                      con la disponibilidad marcada y los resultados de ese
                      horario.
                    </>
                  }
                  confirmar="Eliminar horario"
                  confirmando="Eliminando…"
                  accion={eliminarHorario}
                  campos={{ horario: h.id }}
                  variante="ghost"
                  className="text-muted-foreground size-11"
                />
              </li>
            ),
          )}
        </ul>
      )}

      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">
          {horarios.length === 0
            ? "Agregar el primer horario"
            : "Agregar horario"}
        </h3>
        <FormularioHorario
          accion={crearHorario}
          campos={{ asignacion: idAsignacion, bloque: bloque.id }}
          etiqueta=""
          cantAyudantes={1}
          enviar="Agregar horario"
          enviando="Agregando…"
          icono
        />
      </div>
    </>
  );
}

function FormularioHorario({
  accion,
  campos,
  etiqueta,
  cantAyudantes,
  enviar,
  enviando,
  icono,
  alGuardar,
  alCancelar,
}: {
  accion: (
    anterior: EstadoHorario,
    formulario: FormData,
  ) => Promise<EstadoHorario>;
  campos: Record<string, string>;
  etiqueta: string;
  cantAyudantes: number;
  enviar: string;
  enviando: string;
  icono?: boolean;
  alGuardar?: () => void;
  alCancelar?: () => void;
}) {
  const [estado, enviarFormulario, pendiente] = useActionState(
    async (anterior: EstadoHorario, formulario: FormData) => {
      const r = await accion(anterior, formulario);
      if (r.ok) alGuardar?.();
      return r;
    },
    {},
  );
  const id = useId();
  const error = (campo: "etiqueta" | "cantAyudantes") =>
    estado.errores?.[campo];

  return (
    <form action={enviarFormulario} noValidate className="flex flex-col gap-3">
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      {estado.mensaje && <Aviso>{estado.mensaje}</Aviso>}
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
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
            maxLength={LARGO_MAXIMO_ETIQUETA}
            placeholder="Paralelo 1"
            defaultValue={estado.valores?.etiqueta ?? etiqueta}
            aria-invalid={error("etiqueta") ? true : undefined}
            aria-describedby={error("etiqueta") ? `${id}-e1` : undefined}
            className="h-11 px-3 text-base md:text-base"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-cant`} className="text-sm font-medium">
            Ayudantes
          </label>
          <Input
            id={`${id}-cant`}
            name="cantAyudantes"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAXIMO_AYUDANTES}
            required
            defaultValue={estado.valores?.cantAyudantes ?? cantAyudantes}
            aria-invalid={error("cantAyudantes") ? true : undefined}
            aria-describedby={error("cantAyudantes") ? `${id}-e2` : undefined}
            className="h-11 px-3 text-base tabular-nums md:text-base"
          />
        </div>
      </div>
      {error("etiqueta") && (
        <p id={`${id}-e1`} className="text-destructive text-sm">
          {error("etiqueta")}
        </p>
      )}
      {error("cantAyudantes") && (
        <p id={`${id}-e2`} className="text-destructive text-sm">
          {error("cantAyudantes")}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={pendiente}
          className="h-11 flex-1 px-4 text-base"
        >
          {icono && <Plus aria-hidden />}
          {pendiente ? enviando : enviar}
        </Button>
        {alCancelar && (
          <Button
            type="button"
            variant="outline"
            onClick={alCancelar}
            className="h-11 px-4 text-base"
          >
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}
