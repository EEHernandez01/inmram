import Link from "next/link";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PrintReportButton } from "@/components/reports/print-report-button";
import { formatCurrency, formatDate, formatDateRange } from "@/lib/format";
import { obtenerReportePendientesMensual } from "@/lib/services/pending-reports";

function queryString(filters: Record<string, string>) {
  return new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
}

export default async function MonthlyPendingReportPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; cliente?: string; propiedad?: string; unidad?: string }>;
}) {
  const query = await searchParams;
  const report = await obtenerReportePendientesMensual(query);
  const filters = { periodo: report.periodValue, ...report.filters };
  const downloadHref = `/api/reportes/pendientes?${queryString(filters)}`;

  return <div id="printable-report">
    <PageHeader
      action={<div className="screen-only flex flex-wrap gap-2"><PrintReportButton /><a className="inline-flex min-h-11 items-center justify-center rounded-card bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover" href={downloadHref} rel="noreferrer" target="_blank">Descargar PDF</a></div>}
      description="Saldos abiertos hasta el mes elegido. Los recibos más recientes aparecen primero y los meses rezagados quedan separados al final."
      eyebrow="Análisis"
      title="Saldos pendientes"
    />

    <section aria-label="Filtros del reporte" className="screen-only mt-7 rounded-card border border-border bg-surface p-5">
      <form action="/reportes/pendientes" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" method="get">
        <label className="space-y-2 text-sm font-semibold text-ink">Mes de corte<input className="h-11 w-full rounded border border-border bg-surface px-3 text-sm font-normal text-ink" defaultValue={report.periodValue} name="periodo" required type="month" /></label>
        <label className="space-y-2 text-sm font-semibold text-ink">Cliente<input className="h-11 w-full rounded border border-border bg-surface px-3 text-sm font-normal text-ink" defaultValue={report.filters.cliente} maxLength={120} name="cliente" placeholder="Buscar cliente" type="search" /></label>
        <label className="space-y-2 text-sm font-semibold text-ink">Propiedad<select className="h-11 w-full rounded border border-border bg-surface px-3 text-sm font-normal text-ink" defaultValue={report.filters.propiedad} name="propiedad"><option value="">Todas</option>{report.properties.map((property) => <option key={property.id} value={property.id}>{property.direccion}</option>)}</select></label>
        <label className="space-y-2 text-sm font-semibold text-ink">Unidad<select className="h-11 w-full rounded border border-border bg-surface px-3 text-sm font-normal text-ink" defaultValue={report.filters.unidad} name="unidad"><option value="">Todas</option>{report.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.propiedad.direccion} · {unit.identificador}</option>)}</select></label>
        <button className="min-h-11 self-end rounded-card bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover" type="submit">Aplicar filtros</button>
      </form>
    </section>

    <section aria-label="Resumen mensual" className="mt-6 grid gap-4 sm:grid-cols-2">
      <div className="rounded-card border border-border bg-surface p-5"><p className="text-xs font-medium text-ink-secondary">Recibos con saldo</p><p className="mt-2 text-2xl font-bold tracking-tight text-ink">{report.totalReceipts}</p></div>
      <div className="rounded-card border border-border bg-surface p-5"><p className="text-xs font-medium text-ink-secondary">Total pendiente</p><p className="mt-2 text-2xl font-bold tracking-tight text-danger [font-variant-numeric:tabular-nums]">{formatCurrency(report.totalPending)}</p></div>
    </section>

    {report.groups.length === 0 ? <div className="mt-7"><EmptyState title="Sin saldos pendientes" description="No se encontraron recibos con saldo hasta el mes de corte y los filtros seleccionados." /></div> : <section aria-label="Detalle de recibos pendientes" className="mt-8 space-y-6">
      {report.groups.map((group) => <div className="overflow-x-auto rounded-card border border-border bg-surface" key={group.monthValue}>
        <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border bg-bg px-5 py-4">
          <div><h2 className="font-semibold text-ink">{group.label}{group.isSelected ? " · Mes elegido" : " · Rezago"}</h2><p className="mt-1 text-sm text-ink-secondary">{group.rows.length} recibos</p></div>
          <p className="text-sm font-bold text-danger [font-variant-numeric:tabular-nums]">Saldo del mes: {formatCurrency(group.totalPending)}</p>
        </header>
        <table className="w-full min-w-[950px] text-left text-sm">
          <thead className="border-b border-border text-xs font-semibold uppercase tracking-wide text-ink-secondary"><tr><th className="px-4 py-3">Cliente</th><th className="px-4 py-3">Inmueble / unidad</th><th className="px-4 py-3">Periodo cubierto</th><th className="px-4 py-3">Vencimiento</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Pagado</th><th className="px-4 py-3 text-right">Saldo</th></tr></thead>
          <tbody className="divide-y divide-border">{group.rows.map((row) => <tr className="text-ink" key={row.id}>
            <td className="px-4 py-3 font-semibold">{row.tenant}</td>
            <td className="px-4 py-3">{row.property} · {row.unit}</td>
            <td className="px-4 py-3">{formatDateRange(row.period, row.periodEnd)}</td>
            <td className="px-4 py-3">{formatDate(row.dueDate)}</td>
            <td className="px-4 py-3 text-right [font-variant-numeric:tabular-nums]">{formatCurrency(row.total)}</td>
            <td className="px-4 py-3 text-right [font-variant-numeric:tabular-nums]">{formatCurrency(row.paid)}</td>
            <td className="px-4 py-3 text-right font-bold text-danger [font-variant-numeric:tabular-nums]">{formatCurrency(row.balance)}</td>
          </tr>)}</tbody>
        </table>
      </div>)}
    </section>}
    <p className="screen-only mt-5 text-sm text-ink-secondary"><Link className="font-semibold text-brand hover:text-brand-hover" href="/reportes">Volver a reportes</Link></p>
  </div>;
}
