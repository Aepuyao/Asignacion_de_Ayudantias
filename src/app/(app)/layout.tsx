import { Encabezado } from "@/components/encabezado";

/** Páginas con sesión. El proxy redirige a ingreso si no la hay. */
export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Encabezado />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}
