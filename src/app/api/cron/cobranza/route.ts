import { validCronAuthorization } from "@/lib/http/route-security";
import { ALL_COLLECTION_FREQUENCIES, upcomingReceiptPeriod } from "@/lib/calculations/collection";
import { sincronizarCobranzaSistema } from "@/lib/services/collection";
import { contarAlertasRenovacionSistema, prepararPropuestasRenovacionSistema } from "@/lib/services/inflation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!validCronAuthorization(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }

  const now = new Date();
  const upcomingPeriod = upcomingReceiptPeriod(now);
  const result = await sincronizarCobranzaSistema(now);
  const upcomingResult = upcomingPeriod
    ? await sincronizarCobranzaSistema(now, upcomingPeriod, ALL_COLLECTION_FREQUENCIES)
    : null;
  const [contratosPorVencer, propuestasRenovacion] = await Promise.all([contarAlertasRenovacionSistema(), prepararPropuestasRenovacionSistema()]);
  return Response.json({
    periodo: result.periodo.toISOString().slice(0, 10),
    recibosCreados: result.creados,
    recibosVencidosActualizados: result.actualizadosVencidos,
    periodoAnticipado: upcomingResult?.periodo.toISOString().slice(0, 10) ?? null,
    recibosAnticipadosCreados: upcomingResult?.creados ?? 0,
    contratosPorVencer,
    propuestasRenovacion,
  });
}
