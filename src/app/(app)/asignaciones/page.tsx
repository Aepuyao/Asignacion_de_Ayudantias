import type { Metadata } from "next";
import { Suspense } from "react";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Aviso } from "@/components/aviso";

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
      <Suspense fallback={<ListaCargando />}>
        <ListaAsignaciones />
      </Suspense>
    </>
  );
}

type Rol = "encargado" | "participante";

async function ListaAsignaciones() {
  const usuario = await obtenerUsuario();
  const supabase = await crearClienteServidor();
  // RLS solo devuelve las asignaciones del encargado y aquellas en que
  // participa el usuario.
  const { data, error } = await supabase
    .from("asignacion")
    .select("id_asignacion, nombre, codigo, id_usuario")
    .order("nombre");

  if (error)
    return (
      <Aviso>No pudimos cargar tus asignaciones. Recarga la página.</Aviso>
    );

  const asignaciones = (data ?? []).map((a) => ({
    ...a,
    rol: (a.id_usuario === usuario.id ? "encargado" : "participante") as Rol,
  }));

  if (asignaciones.length === 0)
    return (
      <div className="bg-card text-muted-foreground rounded-xl border border-dashed p-8 text-center">
        Todavía no tienes asignaciones.
      </div>
    );

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {asignaciones.map((a) => (
        <li
          key={a.id_asignacion}
          className="bg-card flex flex-col gap-3 rounded-xl border p-5"
        >
          <EtiquetaRol rol={a.rol} />
          <h2 className="text-lg leading-snug font-bold">{a.nombre}</h2>
          {a.rol === "encargado" && (
            <p className="text-muted-foreground text-sm">
              Código para unirse:{" "}
              <span className="text-foreground font-mono tabular-nums">
                {a.codigo}
              </span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function EtiquetaRol({ rol }: { rol: Rol }) {
  return rol === "encargado" ? (
    <span className="bg-primary text-primary-foreground w-fit rounded-md px-2 py-0.5 text-xs font-semibold">
      Encargado
    </span>
  ) : (
    <span className="bg-secondary text-secondary-foreground w-fit rounded-md border px-2 py-0.5 text-xs font-semibold">
      Participante
    </span>
  );
}

function ListaCargando() {
  return (
    <ul
      aria-busy="true"
      aria-label="Cargando asignaciones"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="bg-card h-32 animate-pulse rounded-xl border motion-reduce:animate-none"
        />
      ))}
    </ul>
  );
}
