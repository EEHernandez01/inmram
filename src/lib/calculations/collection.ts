export const COLLECTION_TIME_ZONE = "America/Mexico_City";

export type CollectionFrequency = "MENSUAL" | "BIMESTRAL" | "SEMESTRAL" | "ANUAL";
export type ReceiptCoverageMode = "ANIVERSARIO" | "MES_CALENDARIO";

const COLLECTION_INTERVALS: Record<CollectionFrequency, number> = {
  MENSUAL: 1,
  BIMESTRAL: 2,
  SEMESTRAL: 6,
  ANUAL: 12,
};

export const MONTHLY_COLLECTION_FREQUENCIES = ["MENSUAL", "BIMESTRAL"] as const;
export const ALL_COLLECTION_FREQUENCIES = ["MENSUAL", "BIMESTRAL", "SEMESTRAL", "ANUAL"] as const;

export function isIncludedInMonthlyCollection(frequency: CollectionFrequency) {
  return frequency === "MENSUAL" || frequency === "BIMESTRAL";
}

const DAY_MS = 86_400_000;

type DateParts = { year: number; month: number; day: number };

function mexicoCityParts(date: Date): DateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: COLLECTION_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const captured = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(captured.year),
    month: Number(captured.month),
    day: Number(captured.day),
  };
}

function utcDate({ year, month, day }: DateParts) {
  return new Date(Date.UTC(year, month - 1, day));
}

export function currentCollectionDate(now = new Date()) {
  return utcDate(mexicoCityParts(now));
}

export function currentReceiptPeriod(now = new Date()) {
  const { year, month } = mexicoCityParts(now);
  return new Date(Date.UTC(year, month - 1, 1));
}

export function upcomingReceiptPeriod(now = new Date()) {
  const today = currentCollectionDate(now);
  const currentPeriod = currentReceiptPeriod(now);
  const nextPeriod = new Date(Date.UTC(currentPeriod.getUTCFullYear(), currentPeriod.getUTCMonth() + 1, 1));
  const generationDate = new Date(nextPeriod);
  generationDate.setUTCDate(generationDate.getUTCDate() - 5);
  return today >= generationDate && today < nextPeriod ? nextPeriod : null;
}

export function collectionPeriodIsAnticipatable(period: Date, now = new Date()) {
  return period > currentReceiptPeriod(now);
}

export function receiptPeriodFromValue(value: string) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (!match) throw new Error("Periodo mensual inválido.");
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
}

export function receiptPeriodValue(period: Date) {
  return `${period.getUTCFullYear()}-${String(period.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function receiptPeriodEnd(period: Date) {
  return new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + 1, 0));
}

export function collectionIntervalMonths(frequency: CollectionFrequency) {
  return COLLECTION_INTERVALS[frequency];
}

export function collectionPeriodIsEligible(period: Date, firstCollectionDate: Date | null, intervalMonths = 1) {
  if (!Number.isInteger(intervalMonths) || intervalMonths < 1) throw new Error("La periodicidad de cobro no es válida.");
  if (!firstCollectionDate) return true;
  if (firstCollectionDate.getTime() > receiptPeriodEnd(period).getTime()) return false;
  const monthOffset = (period.getUTCFullYear() - firstCollectionDate.getUTCFullYear()) * 12
    + period.getUTCMonth() - firstCollectionDate.getUTCMonth();
  return monthOffset >= 0 && monthOffset % intervalMonths === 0;
}

function addMonthsOnContractAnniversary(anchorDate: Date, monthOffset: number) {
  const targetMonth = anchorDate.getUTCFullYear() * 12 + anchorDate.getUTCMonth() + monthOffset;
  const year = Math.floor(targetMonth / 12);
  const month = targetMonth % 12;
  const day = Math.min(anchorDate.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return new Date(Date.UTC(year, month, day));
}

function previousDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate() - 1));
}

export function calculateReceiptCoverage(
  period: Date,
  intervalMonths: number,
  contractEndDate?: Date | null,
  contractStartDate?: Date | null,
  mode: ReceiptCoverageMode = "ANIVERSARIO",
) {
  if (!Number.isInteger(intervalMonths) || intervalMonths < 1) throw new Error("La periodicidad de cobro no es válida.");
  if (mode === "MES_CALENDARIO") {
    if (intervalMonths !== 1) throw new Error("La cobertura por mes calendario solo aplica a contratos mensuales.");
    return { months: 1, periodStart: new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth(), 1)), periodEnd: receiptPeriodEnd(period) };
  }
  if (!contractStartDate) {
    const startMonth = period.getUTCFullYear() * 12 + period.getUTCMonth();
    const contractEndMonth = contractEndDate
      ? contractEndDate.getUTCFullYear() * 12 + contractEndDate.getUTCMonth()
      : startMonth + intervalMonths - 1;
    const months = Math.max(0, Math.min(intervalMonths, contractEndMonth - startMonth + 1));
    const boundary = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + months, 1));
    const periodEnd = contractEndDate && contractEndDate < boundary ? previousDay(contractEndDate) : previousDay(boundary);
    return {
      months,
      periodStart: period,
      periodEnd,
    };
  }
  const anchorDate = contractStartDate;
  const monthOffset = (period.getUTCFullYear() - anchorDate.getUTCFullYear()) * 12
    + period.getUTCMonth() - anchorDate.getUTCMonth();
  const cycleOffset = Math.max(0, monthOffset);
  const periodStart = addMonthsOnContractAnniversary(anchorDate, cycleOffset);
  const unboundedEnd = addMonthsOnContractAnniversary(anchorDate, cycleOffset + intervalMonths);
  const boundary = contractEndDate && contractEndDate < unboundedEnd ? contractEndDate : unboundedEnd;
  const periodEnd = previousDay(boundary);
  const periodMonth = period.getUTCFullYear() * 12 + period.getUTCMonth();
  const contractEndMonth = contractEndDate
    ? contractEndDate.getUTCFullYear() * 12 + contractEndDate.getUTCMonth()
    : periodMonth + intervalMonths - 1;
  const months = periodStart > periodEnd
    ? 0
    : Math.max(1, Math.min(intervalMonths, contractEndMonth - periodMonth + 1));
  return {
    months,
    periodStart,
    periodEnd,
  };
}

export function receiptPeriodsOverlap(
  first: { periodStart: Date; periodEnd: Date },
  second: { periodStart: Date; periodEnd: Date },
) {
  return first.periodStart <= second.periodEnd && second.periodStart <= first.periodEnd;
}

export function receiptPeriodIsCoveredBy(
  period: { periodStart: Date; periodEnd: Date },
  coveringPeriod: { periodStart: Date; periodEnd: Date },
) {
  return coveringPeriod.periodStart <= period.periodStart && coveringPeriod.periodEnd >= period.periodEnd;
}

export function resolveReceiptOverlapStatus({
  fullyCoveredByPaidReceipt,
  overlapsPaidReceipt,
  overlapsUnsettledReceipt,
}: {
  fullyCoveredByPaidReceipt: boolean;
  overlapsPaidReceipt: boolean;
  overlapsUnsettledReceipt: boolean;
}) {
  if (fullyCoveredByPaidReceipt) return "OMITIDO" as const;
  if (overlapsPaidReceipt || overlapsUnsettledReceipt) return "REVISION" as const;
  return null;
}

export function calculatePeriodicCharge(monthlyAmount: number | string, months: number) {
  if (!Number.isInteger(months) || months < 1) throw new Error("El periodo del recibo no es válido.");
  const cents = Math.round(Number(monthlyAmount) * 100) * months;
  if (!Number.isSafeInteger(cents) || cents > 99_999_999_999_999) throw new RangeError("El importe del recibo excede el máximo permitido.");
  return (cents / 100).toFixed(2);
}

export function calculateReceiptDueDate(period: Date, paymentDay: number) {
  if (!Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31) {
    throw new Error("El día de pago debe estar entre 1 y 31.");
  }

  const year = period.getUTCFullYear();
  const month = period.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  return paymentDay <= daysInMonth
    ? new Date(Date.UTC(year, month, paymentDay))
    : new Date(Date.UTC(year, month + 1, 1));
}

export function calculateContractReceiptDueDate(period: Date, paymentDay: number, firstCollectionDate: Date | null) {
  if (firstCollectionDate && firstCollectionDate.getUTCFullYear() === period.getUTCFullYear() && firstCollectionDate.getUTCMonth() === period.getUTCMonth()) return firstCollectionDate;
  return calculateReceiptDueDate(period, paymentDay);
}

export function calculateContractFirstCollectionDate(startDate: Date, paymentDay: number) {
  const startPeriod = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1));
  const firstDueDate = calculateReceiptDueDate(startPeriod, paymentDay);
  if (firstDueDate.getTime() >= startDate.getTime()) return firstDueDate;
  return calculateReceiptDueDate(new Date(Date.UTC(startPeriod.getUTCFullYear(), startPeriod.getUTCMonth() + 1, 1)), paymentDay);
}

export function calculateNextContractCollectionDate({
  currentDate,
  startDate,
  endDate,
  paymentDay,
  firstCollectionDate,
  intervalMonths = 1,
}: {
  currentDate: Date;
  startDate: Date;
  endDate: Date;
  paymentDay: number;
  firstCollectionDate: Date | null;
  intervalMonths?: number;
}) {
  const anchor = firstCollectionDate ?? calculateContractFirstCollectionDate(startDate, paymentDay);
  const currentMonth = currentDate.getUTCFullYear() * 12 + currentDate.getUTCMonth();
  const anchorMonth = anchor.getUTCFullYear() * 12 + anchor.getUTCMonth();
  const firstMonth = Math.max(currentMonth, anchorMonth);
  const currentPeriod = new Date(Date.UTC(Math.floor(firstMonth / 12), firstMonth % 12, 1));

  for (let offset = 0; offset <= intervalMonths + 12; offset += 1) {
    const period = new Date(Date.UTC(currentPeriod.getUTCFullYear(), currentPeriod.getUTCMonth() + offset, 1));
    const dueDate = calculateContractReceiptDueDate(period, paymentDay, anchor);
    if (!collectionPeriodIsEligible(period, anchor, intervalMonths)) continue;
    if (dueDate < currentDate || dueDate < startDate) continue;
    if (dueDate > endDate) return null;
    return dueDate;
  }

  return null;
}

export function calculateReceiptStatus({
  currentDate,
  dueDate,
  paid,
}: {
  currentDate: Date;
  dueDate: Date;
  paid: boolean;
}) {
  if (paid) return "PAGADO" as const;
  return currentDate.getTime() > dueDate.getTime()
    ? ("VENCIDO" as const)
    : ("PENDIENTE" as const);
}

export function calculateReceiptTotal({ rent }: { rent: number }) {
  return Math.round((rent + Number.EPSILON) * 100) / 100;
}

export function calculateReceiptPaymentBalance({
  total,
  payments,
}: {
  total: number;
  payments: readonly { amount: number; reversed?: boolean }[];
}) {
  const totalCents = Math.round(total * 100);
  const paidCents = payments
    .filter((payment) => !payment.reversed)
    .reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);

  return {
    montoPagado: paidCents / 100,
    saldoPendiente: Math.max(0, totalCents - paidCents) / 100,
  };
}

export function calculateOverdueDays(currentDate: Date, dueDate: Date) {
  return Math.max(0, Math.floor((currentDate.getTime() - dueDate.getTime()) / DAY_MS));
}

export function contractOverlapsPeriod({
  startDate,
  endDate,
  period,
}: {
  startDate: Date;
  endDate: Date;
  period: Date;
}) {
  return startDate.getTime() <= receiptPeriodEnd(period).getTime()
    && endDate.getTime() >= period.getTime();
}
