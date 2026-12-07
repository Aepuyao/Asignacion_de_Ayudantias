import type { Rol } from "@/lib/asignaciones/datos";

export function EtiquetaRol({ rol }: { rol: Rol }) {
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
