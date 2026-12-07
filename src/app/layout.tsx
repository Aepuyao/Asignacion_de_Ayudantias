import type { Metadata } from "next";
import { Geist_Mono, Sora, Source_Sans_3 } from "next/font/google";
import { AplicadorTema } from "@/components/tema";
import { SCRIPT_TEMA } from "@/lib/tema";
import "./globals.css";

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  weight: "700",
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Asignación de Ayudantías",
  description: "Asignación automática de ayudantes a paralelos",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${sora.variable} ${sourceSans.variable} ${geistMono.variable} h-full antialiased`}
      // El script de tema agrega la clase "dark" antes de hidratar.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="flex min-h-full flex-col">
        <AplicadorTema />
        {children}
      </body>
    </html>
  );
}
