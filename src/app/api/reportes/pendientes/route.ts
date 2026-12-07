import { safeRouteError } from "@/lib/http/route-security";
import { generarReportePendientesMensualPdf } from "@/lib/services/pending-reports";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  try {
    const { pdf, periodValue } = await generarReportePendientesMensualPdf({
      periodo: search.get("periodo") ?? undefined,
      cliente: search.get("cliente") ?? undefined,
      propiedad: search.get("propiedad") ?? undefined,
      unidad: search.get("unidad") ?? undefined,
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="saldos-pendientes-${periodValue}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return Response.json({ error: safeRouteError(error) }, { status: 400 });
  }
}
