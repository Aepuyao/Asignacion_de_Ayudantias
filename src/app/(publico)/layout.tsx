import { Marca } from "@/components/marca";
import { SelectorTema } from "@/components/tema";

/** Páginas de cuenta: ingreso, registro y recuperación de contraseña. */
export default function LayoutPublico({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
        <Marca />
        <SelectorTema className="ml-auto" />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
        <div className="bg-card w-full max-w-md rounded-xl border p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </main>
    </>
  );
}
