export function calculateInflationFromIndexLevels(baseLevel: number, finalLevel: number) {
  if (!Number.isFinite(baseLevel) || !Number.isFinite(finalLevel) || baseLevel <= 0 || finalLevel <= 0) {
    throw new RangeError("Los niveles del índice deben ser mayores que cero.");
  }
  return finalLevel / baseLevel - 1;
}

export function calculateRenewedRent(currentRent: number, accumulatedInflation: number) {
  if (!Number.isFinite(currentRent) || currentRent <= 0 || !Number.isFinite(accumulatedInflation)) {
    throw new RangeError("La renta y la inflación deben ser válidas.");
  }
  const rentBeforeRounding = currentRent * (1 + accumulatedInflation);
  return Math.ceil(rentBeforeRounding / 100) * 100;
}

export function contractExpirationAlertDays(endDate: Date, currentDate: Date) {
  const day = 86_400_000;
  return Math.ceil((Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()) - Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth(), currentDate.getUTCDate())) / day);
}

export function expirationAlertLevel(days: number) {
  if (days < 0 || days > 90) return null;
  if (days <= 30) return "CRITICO" as const;
  return "PROXIMO" as const;
}

export function isRenewalProposalWindow(contractEnd: Date, currentDate: Date) {
  const proposalMonth = new Date(Date.UTC(contractEnd.getUTCFullYear(), contractEnd.getUTCMonth() - 1, 1));
  const currentMonth = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth(), 1));
  const expirationMonth = new Date(Date.UTC(contractEnd.getUTCFullYear(), contractEnd.getUTCMonth(), 1));
  const expirationMonthEnd = new Date(Date.UTC(contractEnd.getUTCFullYear(), contractEnd.getUTCMonth() + 1, 0));
  return (proposalMonth.getTime() === currentMonth.getTime() || expirationMonth.getTime() === currentMonth.getTime())
    && currentDate.getTime() <= expirationMonthEnd.getTime();
}

export function renewalTermDates(contractEnd: Date) {
  const start = new Date(contractEnd);
  start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  end.setUTCDate(end.getUTCDate() - 1);
  return { start, end };
}

export function renewalInflationMonth(preparedDate: Date) {
  return new Date(Date.UTC(preparedDate.getUTCFullYear(), preparedDate.getUTCMonth() - 1, 1));
}

export function officialRenewalRate(value: number) {
  return { inflation: value / 100, percentage: value.toFixed(2) + "%" };
}
