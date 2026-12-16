import { Marca } from "@/components/marca";
import { SelectorTema } from "@/components/tema";

/** Páginas para alumnos sin cuenta: la encuesta de disponibilidad (B01). */
export default function LayoutAlumno({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="bg-card border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
          <Marca />
          <SelectorTema className="ml-auto" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}
