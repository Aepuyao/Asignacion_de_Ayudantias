"use client";

import { motion } from "motion/react";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="flex max-w-xl flex-col items-center gap-6 text-center"
      >
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Asignación de Ayudantías
        </h1>
        <p className="text-muted-foreground text-lg">
          El profesor define horarios y cupos, los ayudantes marcan su
          disponibilidad y el sistema los asigna automáticamente.
        </p>
        <Button size="lg" disabled>
          Próximamente
        </Button>
      </motion.section>
    </main>
  );
}
