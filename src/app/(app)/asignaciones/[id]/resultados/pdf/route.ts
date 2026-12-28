import { NextResponse, type NextRequest } from "next/server";
import { obtenerAsignacion } from "@/lib/asignaciones/datos";
import { fechaHora } from "@/lib/fechas";
import { armarDatosPdf, nombreArchivoPdf } from "@/lib/pdf/datos-pdf";
import { generarPdfAsignacion } from "@/lib/pdf/documento-asignacion";
import { listarResultados } from "@/lib/resultados/datos";

/**
 * PDF de la asignación con los ayudantes de cada horario. Solo el encargado:
 * la asignación y los resultados se leen con su sesión, así que RLS tampoco
 * entrega los de otras personas. Se genera al pedirlo; no se guarda.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/asignaciones/[id]/resultados/pdf">,
) {
  const { id } = await params;
  const asignacion = await obtenerAsignacion(id);
  if (!asignacion || asignacion.rol !== "encargado")
    return new NextResponse("No encontrado", { status: 404 });

  const { horarios, carga } = await listarResultados(asignacion.id);
  const pdf = await generarPdfAsignacion(
    armarDatosPdf({
      asignacion: asignacion.nombre,
      planilla: asignacion.planilla,
      guardadaEn: asignacion.generadaEn
        ? fechaHora(asignacion.generadaEn)
        : null,
      ahora: fechaHora(new Date().toISOString()),
      horarios,
      carga,
    }),
  );

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoPdf(asignacion.nombre)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
