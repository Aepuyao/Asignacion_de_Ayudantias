import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CampoProps extends React.ComponentProps<"input"> {
  etiqueta: string;
  error?: string;
  ayuda?: string;
}

/** Campo de formulario con etiqueta, texto de ayuda y error accesibles. */
export function Campo({ etiqueta, error, ayuda, ...props }: CampoProps) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor =
    [ayuda && idAyuda, error && idError].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-base">
        {etiqueta}
      </Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor}
        className="h-12 px-3 text-[17px] md:text-[17px]"
        {...props}
      />
      {ayuda && !error && (
        <p id={idAyuda} className="text-muted-foreground text-sm">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
