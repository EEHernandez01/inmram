import assert from "node:assert/strict";
import test from "node:test";
import { calculateRenewedRent, renewalInflationMonth, officialRenewalRate } from "../src/lib/calculations/inflation.ts";

test("Rochester 302 usa la tasa anual oficial de noviembre para la propuesta de diciembre", () => {
  assert.equal(renewalInflationMonth(new Date("2026-12-14")).toISOString().slice(0, 10), "2026-11-01");
  const rate = officialRenewalRate(3.88);
  assert.equal(rate.percentage, "3.88%");
  assert.equal(calculateRenewedRent(30000, rate.inflation), 31200);
});

test("la propuesta de enero usa diciembre del año anterior y muestra dos decimales", () => {
  assert.equal(renewalInflationMonth(new Date("2027-01-12")).toISOString().slice(0, 10), "2026-12-01");
  assert.equal(officialRenewalRate(3.5).percentage, "3.50%");
});
