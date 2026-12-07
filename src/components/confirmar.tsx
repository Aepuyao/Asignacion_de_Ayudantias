"use client";

import { useFormStatus } from "react-dom";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface ConfirmarProps {
  /** Texto del botón que abre el diálogo. */
  disparador: React.ReactNode;
  titulo: string;
  descripcion: React.ReactNode;
  /** Texto del botón que confirma; debe nombrar la acción. */
  confirmar: string;
  confirmando: string;
  accion: (formulario: FormData) => Promise<void>;
  /** Campos ocultos que recibe la acción (por ejemplo, el id). */
  campos: Record<string, string>;
  variante?: "outline" | "ghost" | "destructive";
  className?: string;
}

/** Botón que pide confirmación antes de una acción que borra datos. */
export function Confirmar({
  disparador,
  titulo,
  descripcion,
  confirmar,
  confirmando,
  accion,
  campos,
  variante = "outline",
  className,
}: ConfirmarProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button variant={variante} className={className} />}
      >
        {disparador}
      </AlertDialogTrigger>
      <AlertDialogContent className="data-[size=default]:sm:max-w-md">
        <form action={accion} className="contents">
          {Object.entries(campos).map(([nombre, valor]) => (
            <input key={nombre} type="hidden" name={nombre} value={valor} />
          ))}
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold">
              {titulo}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              {descripcion}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4 text-base">
              Cancelar
            </AlertDialogCancel>
            <BotonConfirmar texto={confirmar} enviando={confirmando} />
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function BotonConfirmar({
  texto,
  enviando,
}: {
  texto: string;
  enviando: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      className="bg-destructive hover:bg-destructive/85 h-11 px-4 text-base text-white"
    >
      {pending ? enviando : texto}
    </Button>
  );
}
