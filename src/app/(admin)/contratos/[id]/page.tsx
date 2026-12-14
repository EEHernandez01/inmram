import Link from "next/link";
import { notFound } from "next/navigation";

import { expireContractAction } from "@/app/_actions/foundation";
import { ReceiptBadge } from "@/components/collection/receipt-badge";
import { ConfirmSubmitButton } from "@/components/forms/confirm-submit-button";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { getSystemUser, WRITE_ROLES } from "@/lib/auth/authorization";
import { calculateNextContractCollectionDate, calculateReceiptPaymentBalance, calculateReceiptTotal, collectionIntervalMonths, currentCollectionDate, receiptPeriodValue } from "@/lib/calculations/collection";
import { formatReceiptCoverageRange, formatCurrency, formatDate } from "@/lib/format";
import { obtenerContrato } from "@/lib/services/foundation";
import { obtenerEstadoPropuestaRenovacion } from "@/lib/services/inflation";

const contractState = {
  ACTIVO: { label: "Activo", className: "bg-brand-soft text-brand" },
  VENCIDO: { label: "Vencido", className: "bg-danger-soft text-danger" },
  CANCELADO: { label: "Cancelado", className: "bg-warning-soft text-warning" },
} as const;

export default async function ContractDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cancelado?: string; renovado?: string; error?: string; solicitud?: string; reciboId?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const [{ user }, contract, renewalProposal] = await Promise.all([getSystemUser(), obtenerContrato(id), obtenerEstadoPropuestaRenovacion(id)]);
  if (!contract) notFound();

  const canWrite = WRITE_ROLES.includes(user.rol as (typeof WRITE_ROLES)[number]) && !contract.unidad.propiedad.archivadaEn;
  const canEdit = canWrite && contract.estado !== "CANCELADO";
  const today = currentCollectionDate();
  const nextCollectionDate = calculateNextContractCollectionDate({
    currentDate: today,
    startDate: contract.fechaInicio,
    endDate: contract.fechaFin,
    paymentDay: contract.diaPago,
    firstCollectionDate: contract.fechaProximoCobro,
    intervalMonths: collectionIntervalMonths(contract.periodicidadCobro),
  });
  const renewalStart = new Date(contract.fechaFin);
  renewalStart.setUTCDate(renewalStart.getUTCDate() + 1);
  const renewalEnd = new Date(renewalStart);
  renewalEnd.setUTCFullYear(renewalEnd.getUTCFullYear() + 1);
  renewalEnd.setUTCDate(renewalEnd.getUTCDate() - 1);
  const renewalAvailable = today.getTime() >= contract.fechaFin.getTime();
  const receiptAccounts = contract.recibos.map((receipt) => {
    const total = calculateReceiptTotal({ rent: Number(receipt.monto) });
    return { receipt, total, ...calculateReceiptPaymentBalance({ total, payments: receipt.pagos.map((payment) => ({ amount: Number(payment.monto) })) }) };
  });
  const unpaidReceipts = receiptAccounts.filter((account) => account.saldoPendiente > 0 && account.receipt.estatus !== "REVISION" && account.receipt.estatus !== "OMITIDO");
  const paidReceipts = receiptAccounts.filter((account) => account.receipt.estatus === "PAGADO");
  const pendingTotal = unpaidReceipts.reduce((sum, account) => sum + account.saldoPendiente, 0);
  const daysRemaining = Math.max(0, Math.ceil((contract.fechaFin.getTime() - today.getTime()) / 86_400_000));
  const guaranteeLabel = contract.tipoGarantia === "AVAL" ? "Aval" : contract.tipoGarantia === "PRENDA" ? "Prenda" : contract.tipoGarantia === "PAGARE" ? "Pagaré" : "Inmueble";
  const status = contractState[contract.estado];
  const cancellationDate = today.toISOString().slice(0, 10);
  const anticipatedPeriod = receiptPeriodValue(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)));
  const generatedReceipt = query.solicitud === "generada" && contract.formaPago === "EFECTIVO"
    ? contract.recibos.find((receipt) => receipt.id === query.reciboId)
    : undefined;
  const guaranteeDetails = [
    ["Correo", contract.emailArrendatario || "No registrado"],
    ["Teléfono", contract.telefonoArrendatario || "No registrado"],
    ["Garantía", guaranteeLabel],
    [contract.tipoGarantia === "PAGARE" ? "Suscriptor" : "Responsable", contract.aval],
    ...(contract.valorGarantia ? [["Valor de garantía", formatCurrency(contract.valorGarantia)]] : []),
    ...(contract.tipoGarantia === "PAGARE" ? [["Importe del pagaré", contract.pagareMonto ? formatCurrency(contract.pagareMonto) : "No registrado"], ["Fecha de emisión", contract.pagareFechaEmision ? formatDate(contract.pagareFechaEmision) : "No registrada"], ["Fecha de vencimiento", contract.pagareFechaVencimiento ? formatDate(contract.pagareFechaVencimiento) : "No registrada"], ["Lugar de pago", contract.pagareLugarPago || "No registrado"]] : []),
  ];

  return <>
    <PageHeader action={canEdit ? <Link className="cursor-pointer rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover" href={`/contratos/${id}/editar`}>Editar contrato</Link> : null} description={contract.arrendatario} eyebrow={contract.estado === "CANCELADO" ? "Contrato cancelado" : "Contrato"} title={`${contract.unidad.propiedad.direccion} · Unidad ${contract.unidad.identificador}`} />
    {contract.unidad.propiedad.archivadaEn ? <Alert className="mt-7" variant="warning">Propiedad archivada: este contrato y sus recibos son solo consulta.</Alert> : null}
    {contract.estado === "CANCELADO" ? <Alert className="mt-7" variant="warning">Contrato cancelado el {formatDate(contract.canceladoEn!)}. Se conserva su historial, pero ya no genera cobros, recordatorios ni renovaciones.</Alert> : null}
    {query.cancelado ? <Alert className="mt-7" variant="success">Contrato cancelado correctamente. Los recibos y pagos ya emitidos se conservaron.</Alert> : null}
    {query.renovado ? <Alert className="mt-7" variant="success">Contrato renovado y ajuste de inflación registrado.</Alert> : null}
    {query.error ? <Alert className="mt-7" variant="danger">{query.error}</Alert> : null}
    {generatedReceipt ? <Alert className="mt-7" variant="success">Solicitud anticipada creada como pendiente. <a className="ml-2 font-semibold underline" href={`/api/recibos/${generatedReceipt.id}/pdf`} rel="noreferrer" target="_blank">Abrir solicitud de pago</a></Alert> : null}

    <section className="mt-7 rounded-3xl bg-brand p-6 text-white shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]"><div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.13em] text-white/65">Estado de cuenta</p><p className="mt-2 font-serif text-3xl font-semibold">{unpaidReceipts.length ? `${unpaidReceipts.length} pago${unpaidReceipts.length === 1 ? " pendiente" : "s pendientes"}` : "Pagos al corriente"}</p><p className="mt-2 text-sm text-white/75">{contract.estado === "CANCELADO" ? `Cancelado el ${formatDate(contract.canceladoEn!)}` : `Vence el ${formatDate(contract.fechaFin)} · ${daysRemaining} días restantes de vigencia`}</p></div><div className="flex flex-wrap gap-3"><Link className="cursor-pointer rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand hover:bg-white/90" href="/cobranza">Gestionar pagos</Link><Link className="cursor-pointer rounded-xl border border-white/35 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10" href={`/propiedades/${contract.unidad.propiedadId}/unidades/${contract.unidadId}`}>Ver unidad</Link></div></div></section>

    <section aria-label="Resumen financiero" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Renta mensual", formatCurrency(contract.rentaMensualBase), "text-brand"], ["Pendiente por cobrar", formatCurrency(pendingTotal), unpaidReceipts.length ? "text-danger" : "text-success"], ["Recibos pagados", `${paidReceipts.length} de ${contract.recibos.length}`, "text-ink"], ["Día habitual de pago", `Día ${contract.diaPago}`, "text-ink"]].map(([label, value, color]) => <div className="rounded-2xl bg-bg p-5 shadow-[5px_5px_12px_#c6cdd6,-5px_-5px_12px_#fff]" key={label}><p className="text-xs font-bold uppercase tracking-[.1em] text-ink-secondary">{label}</p><p className={`mt-2 text-xl font-bold [font-variant-numeric:tabular-nums] ${color}`}>{value}</p></div>)}</section>

    {canEdit && renewalProposal.estado !== "FUERA_DE_VENTANA" ? (
      <section className="mt-8 rounded-3xl bg-bg p-6 shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-serif text-xl font-semibold text-ink">Propuesta de renovación</h2>
          {renewalProposal.estado === "LISTA" ? (
            <a className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-hover"
              href={`/api/contratos/${id}/propuesta-renovacion`} rel="noreferrer" target="_blank">
              Abrir propuesta PDF
            </a>
          ) : null}
        </div>
        {renewalProposal.estado === "LISTA" ? (
          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 text-sm text-ink-secondary lg:grid-cols-4">
            <div><dt>Renta actual</dt><dd className="mt-1 font-semibold text-ink">{formatCurrency(contract.rentaMensualBase)}</dd></div>
            <div><dt>Incremento</dt><dd className="mt-1 font-semibold text-ink">{renewalProposal.percentage}</dd></div>
            <div><dt>Renta propuesta</dt><dd className="mt-1 text-lg font-bold text-brand">{formatCurrency(renewalProposal.rent)}</dd></div>
            <div><dt>Nueva vigencia</dt><dd className="mt-1 font-semibold text-ink">{formatDate(renewalProposal.start)} al {formatDate(renewalProposal.end)}</dd></div>
          </dl>
        ) : <p className="mt-2 text-sm text-warning">Falta la tasa anual. Sincroniza los datos en Inflación.</p>}
      </section>
    ) : null}

    <section className="mt-8"><div className="mb-4 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.13em] text-brand/70">Operación</p><h2 className="mt-1 font-serif text-2xl font-semibold text-ink">Historial de pagos</h2><p className="mt-1 text-sm text-ink-secondary">Recibos generados para este contrato.</p></div><Link className="text-sm font-semibold text-brand hover:text-brand-hover" href="/cobranza">Abrir cobranza</Link></div>{contract.recibos.length === 0 ? <Alert variant="info">Todavía no hay recibos generados para este contrato.</Alert> : <div className="overflow-x-auto rounded-3xl bg-bg shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-brand/10 text-[10px] font-bold uppercase tracking-[.1em] text-ink-secondary"><tr><th className="px-6 py-4">Periodo</th><th className="px-6 py-4">Vencimiento</th><th className="px-6 py-4">Estatus</th><th className="px-6 py-4">Pagado / saldo</th><th className="px-6 py-4 text-right">Total</th><th className="px-6 py-4">Solicitud</th></tr></thead><tbody className="divide-y divide-brand/10">{receiptAccounts.map(({ receipt, total, montoPagado, saldoPendiente }) => <tr className="hover:bg-white/35" key={receipt.id}><td className="px-6 py-5 font-semibold text-ink">{formatReceiptCoverageRange(receipt.periodoInicio, receipt.periodoFin)}</td><td className="px-6 py-5 text-ink-secondary">{formatDate(receipt.fechaVencimiento)}</td><td className="px-6 py-5"><ReceiptBadge status={receipt.estatus} /></td><td className="px-6 py-5 text-ink-secondary"><span className="font-semibold text-ink">{formatCurrency(montoPagado)}</span><span className={saldoPendiente > 0 ? "ml-2 text-danger" : "ml-2 text-success"}>Saldo {formatCurrency(saldoPendiente)}</span></td><td className="px-6 py-5 text-right font-bold text-ink [font-variant-numeric:tabular-nums]">{formatCurrency(total)}</td><td className="px-6 py-5">{contract.formaPago === "EFECTIVO" ? <a className="font-semibold text-brand hover:text-brand-hover" href={`/api/recibos/${receipt.id}/pdf`} rel="noreferrer" target="_blank">Abrir PDF</a> : "—"}</td></tr>)}</tbody></table></div>}</section>

    {canWrite && contract.estado === "ACTIVO" && contract.formaPago === "EFECTIVO" && (contract.periodicidadCobro === "MENSUAL" || contract.periodicidadCobro === "BIMESTRAL") ? <section className="mt-8 rounded-card border border-border bg-surface p-5"><h2 className="text-sm font-semibold text-ink">Solicitud anticipada</h2><p className="mt-2 text-sm text-ink-secondary">Genera un recibo pendiente para un periodo futuro de este contrato.</p><form action={`/api/contratos/${id}/cobranza-anticipada`} className="mt-5 flex flex-wrap items-end gap-4" method="post"><label className="text-xs font-medium text-ink-secondary">Mes a cobrar<input className="mt-2 block rounded border border-border bg-surface px-3 py-2.5 text-sm text-ink" defaultValue={anticipatedPeriod} min={anticipatedPeriod} name="periodo" required type="month" /></label><button className="min-h-11 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover" type="submit">Generar solicitud</button></form></section> : null}

    <section className="mt-8 grid gap-6 xl:grid-cols-2"><div className="rounded-3xl bg-bg p-6 shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]"><p className="text-[10px] font-bold uppercase tracking-[.13em] text-brand/70">Vigencia</p><h2 className="mt-1 font-serif text-xl font-semibold text-ink">Términos del contrato</h2><dl className="mt-5 grid gap-5 sm:grid-cols-2">{[["Inicio", formatDate(contract.fechaInicio)], ["Finalización documentada", formatDate(contract.fechaFin)], ["Próximo cobro", nextCollectionDate ? formatDate(nextCollectionDate) : "Sin configurar"],["Periodicidad de cobro", ({ MENSUAL: "Mensual", BIMESTRAL: "Bimestral", SEMESTRAL: "Semestral", ANUAL: "Anual" } as const)[contract.periodicidadCobro]], ["Forma de pago", contract.formaPago === "EFECTIVO" ? "Efectivo" : "Transferencia"], ["Plazo", `${contract.plazoMeses} meses`], ["Depósito", formatCurrency(contract.depositoGarantia)], ["Estado", status.label], ...(contract.canceladoEn ? [["Fecha de cancelación", formatDate(contract.canceladoEn)], ["Motivo de cancelación", contract.motivoCancelacion ?? "No registrado"]] : [])].map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-ink-secondary">{label}</dt><dd className="mt-1 text-sm font-bold text-ink [font-variant-numeric:tabular-nums]">{value}</dd></div>)}</dl></div><div className="rounded-3xl bg-bg p-6 shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]"><p className="text-[10px] font-bold uppercase tracking-[.13em] text-brand/70">Expediente</p><h2 className="mt-1 font-serif text-xl font-semibold text-ink">Contacto y garantía</h2><dl className="mt-5 grid gap-5 sm:grid-cols-2">{guaranteeDetails.map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-ink-secondary">{label}</dt><dd className="mt-1 break-words text-sm font-bold text-ink">{value}</dd></div>)}</dl></div></section>

    {contract.ajustesInflacion.length > 0 ? <section className="mt-8 rounded-3xl bg-bg p-6 shadow-[7px_7px_15px_#c6cdd6,-7px_-7px_15px_#fff]"><h2 className="font-serif text-xl font-semibold text-ink">Historial de ajustes</h2><div className="mt-4 space-y-3">{contract.ajustesInflacion.map((adjustment) => <div className="flex flex-wrap justify-between gap-3 border-t border-brand/10 pt-3 text-sm" key={adjustment.id}><span className="text-ink-secondary">{adjustment.indiceUsado}</span><span className="font-semibold text-ink [font-variant-numeric:tabular-nums]">{formatCurrency(adjustment.rentaResultante)}</span></div>)}</div></section> : null}
    {canWrite && contract.estado === "ACTIVO" && !renewalAvailable ? <Alert className="mt-7" variant="info">La renovación estará disponible a partir del {formatDate(contract.fechaFin)}.</Alert> : null}
    {canWrite && contract.estado === "ACTIVO" && renewalAvailable ? <section className="mt-7 rounded-card border border-border bg-surface p-5"><h2 className="text-sm font-semibold text-ink">Renovar con inflación anual</h2><p className="mt-2 text-sm text-ink-secondary">Se creará un contrato nuevo y este contrato conservará intacto su historial. La renta se calculará con la inflación anual oficial de Banxico del mes anterior a la preparación de la propuesta.</p><form action={`/api/contratos/${id}/renovar`} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" method="post"><label className="text-xs font-medium text-ink-secondary">Nuevo plazo<input className="mt-2 w-full rounded border border-border px-3 py-2.5 text-sm" defaultValue="12" min="1" name="plazoMeses" required type="number" /></label><label className="text-xs font-medium text-ink-secondary">Inicio<input className="mt-2 w-full rounded border border-border px-3 py-2.5 text-sm" defaultValue={renewalStart.toISOString().slice(0, 10)} name="fechaInicio" required type="date" /></label><label className="text-xs font-medium text-ink-secondary">Finalización<input className="mt-2 w-full rounded border border-border px-3 py-2.5 text-sm" defaultValue={renewalEnd.toISOString().slice(0, 10)} name="fechaFin" required type="date" /></label><div className="flex items-end"><ConfirmSubmitButton message="¿Crear el contrato renovado con la inflación anual oficial de Banxico?">Renovar contrato</ConfirmSubmitButton></div></form></section> : null}
    {canWrite && contract.estado === "ACTIVO" ? <section className="mt-8 grid gap-6 border-t border-border pt-6 lg:grid-cols-2"><form action={expireContractAction.bind(null, id)} className="rounded-card border border-border bg-surface p-5"><h2 className="text-sm font-semibold text-ink">Marcar como vencido</h2><p className="mt-2 text-sm text-ink-secondary">Úsalo cuando la vigencia termine sin una renovación. El historial se conservará.</p><div className="mt-5"><ConfirmSubmitButton message="¿Marcar este contrato como vencido? El historial se conservará.">Marcar contrato como vencido</ConfirmSubmitButton></div></form><form action={`/api/contratos/${id}/cancelar`} className="rounded-card border border-warning/30 bg-warning-soft/40 p-5" method="post"><h2 className="text-sm font-semibold text-ink">Cancelar contrato activo</h2><p className="mt-2 text-sm text-ink-secondary">No elimina pagos ni recibos emitidos. Esta acción detiene cobros, recordatorios y renovaciones futuras.</p><div className="mt-5 grid gap-4"><label className="text-xs font-medium text-ink-secondary">Fecha efectiva de cancelación<input className="mt-2 w-full rounded border border-border bg-surface px-3 py-2.5 text-sm text-ink" defaultValue={cancellationDate} max={cancellationDate} min={contract.fechaInicio.toISOString().slice(0, 10)} name="fechaCancelacion" required type="date" /></label><label className="text-xs font-medium text-ink-secondary">Motivo de cancelación<textarea className="mt-2 min-h-24 w-full rounded border border-border bg-surface px-3 py-2.5 text-sm text-ink" maxLength={2000} minLength={3} name="motivoCancelacion" required /></label><div><ConfirmSubmitButton className="cursor-pointer rounded-xl bg-warning px-4 py-2.5 text-sm font-semibold text-ink hover:opacity-90" message="¿Cancelar este contrato? Se conservarán los recibos, pagos e historial ya emitidos.">Cancelar contrato</ConfirmSubmitButton></div></div></form></section> : null}
  </>;
}
