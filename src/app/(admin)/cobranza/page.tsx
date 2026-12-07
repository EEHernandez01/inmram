import { EstadoRecibo } from "@/generated/prisma/enums";
import Link from "next/link";
import { ReceiptMobileCard } from "@/components/collection/receipt-mobile-card";
import { ReceiptPrintControls } from "@/components/collection/receipt-print-controls";
import { receiptStatusLabels } from "@/components/collection/receipt-badge";
import { ReceiptTable } from "@/components/collection/receipt-table";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/form-controls";
import { PageHeader } from "@/components/ui/page-header";
import { getSystemUser, WRITE_ROLES } from "@/lib/auth/authorization";
import {
  currentCollectionDate,
  currentReceiptPeriod,
  receiptPeriodFromValue,
  receiptPeriodValue,
} from "@/lib/calculations/collection";
import { formatCurrency, formatDate, formatPercent, toDateInput } from "@/lib/format";
import { listarCobranzaMensual } from "@/lib/services/collection";
import { listarPropuestasRenovacionEnPeriodo } from "@/lib/services/inflation";
import {
  receiptPeriodSchema,
  receiptStatusFilterSchema,
} from "@/lib/validation/collection";

const RECEIPTS_PER_PAGE = 20;

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{
    actualizados?: string;
    anticipados?: string;
    error?: string;
    estatus?: string;
    generados?: string;
    notificado?: string;
    pago?: string;
    revision?: string;
    buscar?: string;
    pagina?: string;
    periodo?: string;
    periodoAnticipado?: string;
    rezagados?: string;
  }>;
}) {
  const [query, { user }] = await Promise.all([searchParams, getSystemUser()]);
  const parsedPeriod = receiptPeriodSchema.safeParse(query.periodo);
  const parsedUpcomingPeriod = receiptPeriodSchema.safeParse(query.periodoAnticipado);
  const period = parsedPeriod.success
    ? receiptPeriodFromValue(parsedPeriod.data)
    : currentReceiptPeriod();
  const periodValue = receiptPeriodValue(period);
  const parsedStatus = receiptStatusFilterSchema.safeParse(query.estatus);
  const status = parsedStatus.success ? parsedStatus.data : undefined;
  const includeArrears = query.rezagados === "1";
  const search = query.buscar?.trim().slice(0, 100) || undefined;
  const requestedPage = Number(query.pagina);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [{ receipts, summary, counts, pagination }, renewalProposals] = await Promise.all([
    listarCobranzaMensual({ period, status, search, includeArrears, pagination: { pagina: page, limite: RECEIPTS_PER_PAGE } }),
    listarPropuestasRenovacionEnPeriodo(period),
  ]);
  const canWrite = WRITE_ROLES.includes(
    user.rol as (typeof WRITE_ROLES)[number],
  );
  const paymentDate = toDateInput(currentCollectionDate());
  const collectionProgress = Math.min(100, Math.max(0, summary.porcentajeCobrado));
  const delinquencyProgress = Math.min(100, Math.max(0, summary.tasaMorosidad));
  const periodLabel = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" }).format(period);
  const paidCircumference = (collectionProgress / 100) * 2 * Math.PI * 24;
  const statusFilters = [
    { label: "Todos", value: undefined, count: counts?.todos ?? 0 },
    { label: "Por cobrar", value: EstadoRecibo.PENDIENTE, count: counts?.pendientes ?? 0 },
    { label: "Vencidos", value: EstadoRecibo.VENCIDO, count: counts?.vencidos ?? 0 },
    { label: "Pagados", value: EstadoRecibo.PAGADO, count: counts?.pagados ?? 0 },
    { label: "Revisión", value: EstadoRecibo.REVISION, count: counts?.revision ?? 0 },
    { label: "Omitidos", value: EstadoRecibo.OMITIDO, count: counts?.omitidos ?? 0 },
  ] as const;
  const defaultPeriodValue = receiptPeriodValue(currentReceiptPeriod());
  const collectionUrl = (nextStatus?: EstadoRecibo, nextPage = 1, nextSearch: string | null | undefined = search, nextPeriod = periodValue, nextIncludeArrears = includeArrears) => {
    const params = new URLSearchParams({ periodo: nextPeriod });
    if (nextStatus) params.set("estatus", nextStatus);
    if (nextSearch) params.set("buscar", nextSearch);
    if (nextIncludeArrears) params.set("rezagados", "1");
    if (nextPage > 1) params.set("pagina", String(nextPage));
    return `/cobranza?${params.toString()}`;
  };
  const hasFilters = Boolean(search || status || includeArrears || periodValue !== defaultPeriodValue);
  const firstReceipt = pagination && pagination.total > 0 ? (pagination.pagina - 1) * RECEIPTS_PER_PAGE + 1 : 0;
  const lastReceipt = Math.min((pagination?.pagina ?? 1) * RECEIPTS_PER_PAGE, pagination?.total ?? 0);
  const firstVisiblePage = Math.max(1, Math.min((pagination?.pagina ?? 1) - 2, (pagination?.paginas ?? 1) - 4));
  const visiblePages = Array.from({ length: Math.min(pagination?.paginas ?? 1, 5) }, (_, index) => firstVisiblePage + index);

  return (
    <>
      <PageHeader
        action={
          <div className="flex flex-wrap gap-2">
            <Link className="inline-flex min-h-11 items-center justify-center rounded-card border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-bg" href="/reportes/pagos">
              Historial de pagos
            </Link>
            <Link className="inline-flex min-h-11 items-center justify-center rounded-card border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-bg" href={`/reportes/pendientes?periodo=${periodValue}`}>
              Reporte de pendientes
            </Link>
            {canWrite ? (
              <form action="/api/cobranza/generar" method="post">
                <Button type="submit">Generar/actualizar cobranza</Button>
              </form>
            ) : null}
          </div>
        }
        description="Seguimiento mensual de recibos, pagos y morosidad."
        eyebrow="Operación"
        title="Cobranza"
      />

      {query.error ? <Alert className="mt-6" variant="danger">{query.error}</Alert> : null}
      {query.generados !== undefined ? (
        <Alert className="mt-6" variant="success">
          Proceso completado: {query.generados} recibos creados y{" "}
          {query.actualizados ?? "0"} vencimientos actualizados.
          {parsedUpcomingPeriod.success ? (
            <span className="ml-1">
              También se crearon {query.anticipados ?? "0"} recibos para {parsedUpcomingPeriod.data}.{" "}
              <Link className="font-semibold underline underline-offset-2" href={collectionUrl(undefined, 1, null, parsedUpcomingPeriod.data)}>
                Ver recibos del periodo
              </Link>.
            </span>
          ) : null}
        </Alert>
      ) : null}
      {query.pago ? (
        <Alert className="mt-6" variant="success">
          {query.pago === "registrado"
            ? "Pago registrado correctamente."
            : "El movimiento fue revertido y el saldo se recalculó."}
        </Alert>
      ) : null}
      {query.revision ? <Alert className="mt-6" variant="success">La revisión del recibo se resolvió y quedó registrada en auditoría.</Alert> : null}
      {query.notificado ? (
        <Alert className="mt-6" variant="success">
          Recordatorio enviado correctamente.
        </Alert>
      ) : null}

      <section aria-label="Resumen del periodo" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article className="flex items-center gap-5 rounded-card border border-border bg-surface p-5 sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:flex-col lg:items-start lg:justify-center">
          <div aria-label={`Avance de cobranza: ${formatPercent(summary.porcentajeCobrado)}`} className="relative grid size-24 shrink-0 place-items-center" role="img">
            <svg aria-hidden="true" className="size-full -rotate-90" viewBox="0 0 56 56">
              <circle className="text-brand-soft" cx="28" cy="28" fill="none" r="24" stroke="currentColor" strokeWidth="5" />
              <circle className="text-brand" cx="28" cy="28" fill="none" r="24" stroke="currentColor" strokeDasharray={`${paidCircumference} ${2 * Math.PI * 24}`} strokeLinecap="round" strokeWidth="5" />
            </svg>
            <span aria-hidden="true" className="absolute text-lg font-bold tracking-tight text-brand [font-variant-numeric:tabular-nums]">{formatPercent(summary.porcentajeCobrado)}</span>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.1em] text-ink-secondary">Avance de cobranza</p>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">De {formatCurrency(summary.esperado)} esperados, se han cobrado {formatCurrency(summary.cobrado)}.</p>
          </div>
        </article>

        <article className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium text-ink-secondary">Monto esperado</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-brand [font-variant-numeric:tabular-nums]">{formatCurrency(summary.esperado)}</p>
          <p className="mt-1 text-xs text-ink-secondary">Total de recibos del periodo</p>
        </article>

        <article className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium text-ink-secondary">Monto cobrado</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-success [font-variant-numeric:tabular-nums]">{formatCurrency(summary.cobrado)}</p>
          <div aria-label={`${formatPercent(collectionProgress)} del monto esperado cobrado`} className="mt-4 h-2 overflow-hidden rounded-pill bg-brand-soft" role="progressbar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={collectionProgress}>
            <div className="h-full rounded-pill bg-success transition-[width]" style={{ width: `${collectionProgress}%` }} />
          </div>
        </article>

        <article className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs font-medium text-ink-secondary">Recibos vencidos</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-danger [font-variant-numeric:tabular-nums]">{summary.recibosVencidos}</p>
          <p className="mt-1 text-xs text-ink-secondary">Requieren seguimiento</p>
        </article>

        <article className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-ink-secondary">Tasa de morosidad</p>
            <p className="text-lg font-bold tracking-tight text-danger [font-variant-numeric:tabular-nums]">{formatPercent(summary.tasaMorosidad)}</p>
          </div>
          <div aria-label={`${formatPercent(delinquencyProgress)} de recibos vencidos`} className="mt-4 h-2 overflow-hidden rounded-pill bg-danger-soft" role="progressbar" aria-valuemax={100} aria-valuemin={0} aria-valuenow={delinquencyProgress}>
            <div className="h-full rounded-pill bg-danger transition-[width]" style={{ width: `${delinquencyProgress}%` }} />
          </div>
          <p className="mt-2 text-xs text-ink-secondary">Proporción de recibos vencidos</p>
        </article>
      </section>

      {renewalProposals.length ? <section aria-label="Propuestas de renovación del periodo" className="mt-7 rounded-card border border-border bg-surface p-5">
        <div className="mb-4">
          <p className="text-xs font-bold uppercase tracking-[.13em] text-brand">Renovaciones</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-ink">Contratos que vencen en {periodLabel}</h2>
        </div>
        <div className="divide-y divide-border">
          {renewalProposals.map((proposal) => <article className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0" key={proposal.id}>
            <div>
              <p className="font-semibold text-ink">{proposal.unidad.propiedad.direccion} · Unidad {proposal.unidad.identificador}</p>
              <p className="mt-1 text-sm text-ink-secondary">{proposal.arrendatario} · Vence el {formatDate(proposal.fechaFin)}</p>
            </div>
            {proposal.estadoPropuesta === "LISTA" ? <Link className="font-semibold text-brand underline underline-offset-2" href={`/api/contratos/${proposal.id}/propuesta-renovacion`} target="_blank">Abrir propuesta PDF</Link>
              : <p className="text-sm text-ink-secondary">{proposal.estadoPropuesta === "PENDIENTE_INFLACION" ? "Pendiente del dato anual CP151." : "La propuesta se preparará automáticamente."}</p>}
          </article>)}
        </div>
      </section> : null}

      <section className="mt-7 rounded-card border border-border bg-surface p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-semibold text-ink">Explora los pagos del periodo</p>
            <p className="mt-1 text-sm text-ink-secondary">Empieza por los vencidos y registra un pago directamente desde cada recibo.</p>
            <nav aria-label="Filtrar recibos por estatus" className="mt-4 flex flex-wrap gap-2">
              {statusFilters.map((filter) => {
                const selected = (filter.value ?? undefined) === status;
                return <Link aria-current={selected ? "page" : undefined} className={`inline-flex items-center gap-2 rounded-pill px-3 py-1.5 text-sm font-semibold transition-colors ${selected ? "bg-brand text-white" : "bg-bg text-ink-secondary hover:bg-brand-soft hover:text-brand"}`} href={collectionUrl(filter.value)} key={filter.label}>{filter.label}<span className={selected ? "rounded-pill bg-white/20 px-2 py-0.5 text-xs" : "rounded-pill bg-surface px-2 py-0.5 text-xs"}>{filter.count}</span></Link>;
              })}
            </nav>
          </div>
          <form action="/cobranza" className="flex flex-col gap-3 sm:flex-row sm:items-end" method="get">
            {status ? <input name="estatus" type="hidden" value={status} /> : null}
            <Field label="Buscar recibo">
              <div className="relative">
                <svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-brand" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></svg>
                <Input className="h-11 pl-9" defaultValue={search} maxLength={100} name="buscar" placeholder="Inquilino, dirección o unidad" type="search" />
              </div>
            </Field>
            <Field label="Periodo">
              <Input defaultValue={periodValue} name="periodo" type="month" />
            </Field>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
              <input defaultChecked={includeArrears} className="size-4 accent-brand" name="rezagados" type="checkbox" value="1" />
              Incluir rezagados sin liquidar
            </label>
            <div className="flex items-end gap-2">
              <Button className="sm:self-end" type="submit" variant="secondary">Aplicar</Button>
              {hasFilters ? <Link className="inline-flex h-11 items-center justify-center rounded border border-border bg-surface px-3 text-sm font-semibold text-ink hover:bg-bg" href="/cobranza">Limpiar</Link> : null}
            </div>
          </form>
        </div>
        {search || periodValue !== defaultPeriodValue || includeArrears ? <nav aria-label="Filtros activos" className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <span className="text-xs font-semibold text-ink-secondary">Activos:</span>
          {search ? <Link aria-label={`Quitar búsqueda: ${search}`} className="rounded-pill bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand" href={collectionUrl(status, 1, null)}>Búsqueda: {search} <span aria-hidden="true">×</span></Link> : null}
          {periodValue !== defaultPeriodValue ? <Link aria-label="Quitar filtro de periodo" className="rounded-pill bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand" href={collectionUrl(status, 1, search, defaultPeriodValue)}>Periodo: {periodValue} <span aria-hidden="true">×</span></Link> : null}
          {includeArrears ? <Link aria-label="Quitar meses rezagados" className="rounded-pill bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand" href={collectionUrl(status, 1, search, periodValue, false)}>Incluye rezagados <span aria-hidden="true">×</span></Link> : null}
        </nav> : null}
      </section>

      <section className="mt-7">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">{status ? receiptStatusLabels[status] : "Todos los recibos"}</h2>
            <p className="mt-1 text-sm text-ink-secondary">{pagination?.total ?? receipts.length} {(pagination?.total ?? receipts.length) === 1 ? "recibo" : "recibos"} en esta vista</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {status ? <Link className="text-sm font-semibold text-brand hover:text-brand-hover" href={collectionUrl()}>Ver todos</Link> : null}
            <ReceiptPrintControls
              includeArrears={includeArrears}
              periodValue={periodValue}
              receipts={receipts.filter((receipt) => receipt.contrato.formaPago === "EFECTIVO").map((receipt) => ({
                id: receipt.id,
                label: `${receipt.contrato.unidad.propiedad.direccion} · Unidad ${receipt.contrato.unidad.identificador} — ${receipt.contrato.arrendatario}`,
              }))}
              search={search}
              status={status}
              total={pagination?.totalImprimible ?? receipts.filter((receipt) => receipt.contrato.formaPago === "EFECTIVO").length}
            />
          </div>
        </div>
        {receipts.length === 0 ? (
          <EmptyState
            description="No hay recibos que coincidan con el periodo y estatus seleccionados."
            title="Sin recibos"
          />
        ) : (
          <>
            <div className="space-y-4 lg:hidden">
              {receipts.map((receipt) => (
                <ReceiptMobileCard
                  canWrite={canWrite}
                  key={receipt.id}
                  paymentDate={paymentDate}
                  periodValue={periodValue}
                  receipt={receipt}
                />
              ))}
            </div>
            <ReceiptTable
              canWrite={canWrite}
              paymentDate={paymentDate}
              periodValue={periodValue}
              receipts={receipts}
            />
          </>
        )}
        {pagination && pagination.paginas > 1 ? <>
          <p className="mt-5 text-center text-sm text-ink-secondary">Mostrando <span className="font-semibold text-ink">{firstReceipt}–{lastReceipt}</span> de <span className="font-semibold text-ink">{pagination.total}</span> recibos</p>
          <nav aria-label="Paginación de cobranza" className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Link aria-disabled={pagination.pagina === 1} className={`rounded border border-border px-3 py-2 text-sm font-semibold ${pagination.pagina === 1 ? "pointer-events-none text-ink-secondary/50" : "text-ink hover:bg-bg"}`} href={collectionUrl(status, pagination.pagina - 1)} tabIndex={pagination.pagina === 1 ? -1 : undefined}>Anterior</Link>
            {visiblePages.map((pageNumber) => pageNumber === pagination.pagina
              ? <span aria-current="page" className="rounded bg-brand px-3 py-2 text-sm font-semibold text-white" key={pageNumber}>{pageNumber}</span>
              : <Link className="rounded border border-border px-3 py-2 text-sm font-semibold text-ink hover:bg-bg" href={collectionUrl(status, pageNumber)} key={pageNumber}>{pageNumber}</Link>)}
            <Link aria-disabled={pagination.pagina === pagination.paginas} className={`rounded border border-border px-3 py-2 text-sm font-semibold ${pagination.pagina === pagination.paginas ? "pointer-events-none text-ink-secondary/50" : "text-ink hover:bg-bg"}`} href={collectionUrl(status, pagination.pagina + 1)} tabIndex={pagination.pagina === pagination.paginas ? -1 : undefined}>Siguiente</Link>
          </nav>
        </> : null}
      </section>
    </>
  );
}
