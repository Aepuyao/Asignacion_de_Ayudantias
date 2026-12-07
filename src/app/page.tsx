"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { cn } from "cn";
import { Marca } from "@/components/marca";
import { SelectorTema } from "@/components/tema";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
        <Marca />
        <SelectorTema className="ml-auto" />
      </header>
      <main className="flex flex-1 items-center justify-center p-8">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="flex max-w-xl flex-col items-center gap-6 text-center"
        >
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Asignación de Ayudantías
          </h1>
          <p className="text-muted-foreground text-lg">
            El encargado define horarios y cupos, los ayudantes marcan su
            disponibilidad y el sistema los asigna automáticamente.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/ingreso"
              className={cn(buttonVariants(), "h-[46px] px-5 text-base")}
            >
              Ingresar
            </Link>
            <Link
              href="/registro"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-[46px] px-5 text-base",
              )}
            >
              Crear cuenta
            </Link>
          </div>
        </motion.section>
      </main>
    </>
  );
}
