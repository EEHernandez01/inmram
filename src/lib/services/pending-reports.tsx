import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import { EstadoRecibo } from "@/generated/prisma/enums";
import { getOwnerScope, REPORT_ROLES, requireSystemRole } from "@/lib/auth/authorization";
import { calculateReceiptPaymentBalance, currentReceiptPeriod, receiptPeriodEnd, receiptPeriodFromValue, receiptPeriodValue } from "@/lib/calculations/collection";
import { formatReceiptPeriodRange } from "@/lib/format";
import { MonthlyPendingReportDocument } from "@/lib/pdf/monthly-pending-report-document";
import { prisma } from "@/lib/db/prisma";
import { monthlyPendingReportSchema } from "@/lib/validation/pending-reports";

export async function obtenerReportePendientesMensual(input: unknown = {}) {
  const filters = monthlyPendingReportSchema.parse(input);
  const { user, session } = await requireSystemRole(REPORT_ROLES);
  const ownerId = await getOwnerScope();
  const period = filters.periodo ? receiptPeriodFromValue(filters.periodo) : currentReceiptPeriod();
  const monthEnd = receiptPeriodEnd(period);
  const propertyId = filters.propiedad || undefined;
  const unitId = filters.unidad || undefined;
  const tenantSearch = filters.cliente || undefined;
  const unitScope = {
    propietarioId: ownerId ?? undefined,
    id: unitId,
    propiedadId: propertyId,
    propiedad: { archivadaEn: null },
    contratos: tenantSearch ? { some: { arrendatario: { contains: tenantSearch, mode: "insensitive" as const } } } : undefined,
  };

  const [receipts, properties, units] = await Promise.all([
    prisma.recibo.findMany({
      where: {
        fechaVencimiento: { gte: period, lte: monthEnd },
        estatus: { notIn: [EstadoRecibo.REVISION, EstadoRecibo.OMITIDO] },
        contrato: {
          arrendatario: tenantSearch ? { contains: tenantSearch, mode: "insensitive" } : undefined,
          unidad: {
            propietarioId: ownerId ?? undefined,
            id: unitId,
            propiedadId: propertyId,
            propiedad: { archivadaEn: null },
          },
        },
      },
      orderBy: [{ contrato: { arrendatario: "asc" } }, { fechaVencimiento: "asc" }],
      include: {
        contrato: {
          select: {
            arrendatario: true,
            unidad: { select: { id: true, identificador: true, propiedad: { select: { direccion: true } } } },
          },
        },
        pagos: { select: { monto: true, anuladoEn: true } },
      },
    }),
    prisma.propiedad.findMany({
      where: { archivadaEn: null, unidades: { some: { propietarioId: ownerId ?? undefined } } },
      orderBy: { direccion: "asc" },
      select: { id: true, direccion: true },
    }),
    prisma.unidad.findMany({
      where: unitScope,
      orderBy: [{ propiedad: { direccion: "asc" } }, { identificador: "asc" }],
      select: { id: true, identificador: true, propiedad: { select: { id: true, direccion: true } } },
    }),
  ]);

  const rows = receipts.flatMap((receipt) => {
    const total = Number(receipt.monto);
    const balance = calculateReceiptPaymentBalance({
      total,
      payments: receipt.pagos.map((payment) => ({ amount: Number(payment.monto), reversed: Boolean(payment.anuladoEn) })),
    });
    if (balance.saldoPendiente <= 0) return [];
    return [{
      id: receipt.id,
      tenant: receipt.contrato.arrendatario,
      property: receipt.contrato.unidad.propiedad.direccion,
      unit: receipt.contrato.unidad.identificador,
      period: receipt.periodoInicio,
      periodEnd: receipt.periodoFin,
      dueDate: receipt.fechaVencimiento,
      total,
      paid: balance.montoPagado,
      balance: balance.saldoPendiente,
    }];
  });

  return {
    period,
    periodValue: receiptPeriodValue(period),
    filters: { cliente: filters.cliente ?? "", propiedad: propertyId ?? "", unidad: unitId ?? "" },
    properties,
    units,
    rows,
    totalPending: rows.reduce((sum, row) => sum + Math.round(row.balance * 100), 0) / 100,
    issuer: user.perfil?.razonSocial || user.perfil?.nombreCompleto || session.user.name || "Administración de rentas",
  };
}

export async function generarReportePendientesMensualPdf(input: unknown = {}) {
  const report = await obtenerReportePendientesMensual(input);
  const month = formatReceiptPeriodRange(report.period, receiptPeriodEnd(report.period));
  const pdf = await renderToBuffer(<MonthlyPendingReportDocument data={{ ...report, month }} />);
  return { pdf, periodValue: report.periodValue };
}
