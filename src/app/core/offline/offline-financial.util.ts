import {
  CurrencyCode,
  InstallmentScheduleItem,
  InstallmentSimulationResponse,
  RatePeriod,
  RateType,
} from '../models/domain.models';

import { FinancialDecimal, decimalPercent, effectiveRate, roundFinancial } from '../utils/financial-decimal';

/**
 * Input configuration matching backend FinancialEngine and CommercialCalendar parameters.
 */
export interface OfflineSimulationInput {
  amount: number;
  installments: number;
  currency: CurrencyCode;
  purchaseDateTime: string;
  cutoffDay: number;
  cutoffTime: string;
  paymentDay: number;
  rateType: RateType;
  ratePeriod: RatePeriod;
  rateDecimal: number;
  capDays?: number | null;
  applyGracePeriod?: boolean;
}

/**
 * Rounds a number using standard HALF_UP financial rounding.
 *
 * @param value Raw floating-point number.
 * @param scale Decimal digits (2 for PEN/USD cents, 10 for internal rates).
 * @returns Rounded numeric value.
 */
export function roundHalfUp(value: number, scale = 2): number {
  return Number.isFinite(value) ? roundFinancial(value, scale).toNumber() : 0;
}

/**
 * Converts a declared nominal or effective rate into an effective rate over `targetDays`
 * under Peru's 360/30 commercial calendar convention.
 *
 * @param rateDecimal Interest rate as a decimal fraction (e.g. 0.185 for 18.5%).
 * @param rateType Rate convention ('EFECTIVA' or 'NOMINAL').
 * @param ratePeriod Declared rate period.
 * @param capDays Capitalization frequency in days for NOMINAL rates (defaults to 1).
 * @param targetDays Horizon in days (e.g. 30 for TEM or graceDays for capitalization).
 * @returns Effective decimal rate for `targetDays`.
 */
export function toEffectiveRateForDays(
  rateDecimal: number,
  rateType: RateType,
  ratePeriod: RatePeriod,
  capDays: number | null | undefined,
  targetDays: number,
): number {
  return effectiveRate(rateDecimal, rateType, ratePeriod, capDays, targetDays).toNumber();
}

function daysBetweenYmd(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = toIso.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/**
 * Annual cost rate (TCEA) from dated cash flows: solves P = sum(R_k / (1 + r)^(d_k / 360))
 * with real calendar days from the origin date to each due date.
 *
 * @param initialPrincipal Financed amount at the origin date.
 * @param originDateIso Origin date (YYYY-MM-DD).
 * @param schedule Installment schedule; grace rows and zero payments are ignored.
 * @returns TCEA as a decimal fraction rounded to 10 digits, or 0 when it cannot be computed.
 */
export function calculateCashFlowTcea(
  initialPrincipal: number,
  originDateIso: string,
  schedule: readonly InstallmentScheduleItem[],
): number {
  return roundFinancial(cashFlowAnnualRate(initialPrincipal, originDateIso, schedule), 10).toNumber();
}

function cashFlowAnnualRate(
  initialPrincipal: number,
  originDateIso: string,
  schedule: readonly InstallmentScheduleItem[],
) {
  const zero = new FinancialDecimal(0);
  const one = new FinancialDecimal(1);
  const flows = schedule
    .filter((row) => !row.isGrace && row.payment > 0)
    .map((row) => ({
      amount: new FinancialDecimal(row.payment),
      days: Math.max(1, daysBetweenYmd(originDateIso, row.dueDate)),
    }));
  const total = flows.reduce((sum, flow) => sum.plus(flow.amount), zero);
  if (!(initialPrincipal > 0) || flows.some((flow) => !Number.isFinite(flow.days))
      || total.lte(initialPrincipal)) {
    return zero;
  }
  let low = zero;
  let high = one;
  // Solve for the daily discount factor, which lies between zero and one.
  for (let i = 0; i < 96; i += 1) {
    const middle = low.plus(high).div(2);
    const presentValue = flows.reduce(
      (sum, flow) => sum.plus(flow.amount.times(middle.pow(flow.days))),
      zero,
    );
    if (presentValue.lt(initialPrincipal)) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return one.div(low.plus(high).div(2).pow(360)).minus(1);
}

/**
 * Input configuration for computing single end-of-cycle payment interest under 360/30 rules.
 */
export interface SinglePaymentPreviewInput {
  amount: number;
  purchaseDateTime: string;
  cutoffDay: number;
  cutoffTime: string;
  paymentDay: number;
  rateType: RateType;
  ratePeriod: RatePeriod;
  rateDecimal: number;
  capDays?: number | null;
}

/**
 * Computed single-payment interest breakdown matching FinancialEngine.calculateSinglePaymentInterest.
 */
export interface SinglePaymentPreviewResult {
  principal: number;
  interest: number;
  totalWithInterest: number;
  elapsedDays: number;
  paymentDateIso: string;
}

/**
 * Computes compensatory interest for a single end-of-cycle payment purchase using exact 360/30 rules.
 *
 * @param input Principal, purchase timestamp, billing cycle config, and compensatory rate spec.
 * @returns Principal, single-payment interest, total exposure, elapsed days, and due date.
 */
export function calculateSinglePaymentPreview(
  input: SinglePaymentPreviewInput,
): SinglePaymentPreviewResult {
  const principal = roundHalfUp(Math.max(0, input.amount), 2);
  const cycle = resolveCommercialCycle(
    input.purchaseDateTime,
    input.cutoffDay,
    input.cutoffTime,
    input.paymentDay,
  );
  if (principal <= 0) {
    return {
      principal: 0,
      interest: 0,
      totalWithInterest: 0,
      elapsedDays: cycle.graceDays,
      paymentDateIso: cycle.paymentDateIso,
    };
  }
  const factor = effectiveRate(
    input.rateDecimal,
    input.rateType,
    input.ratePeriod,
    input.capDays,
    cycle.graceDays,
  );
  const interest = roundFinancial(factor.times(principal), 2);
  return {
    principal,
    interest: interest.toNumber(),
    totalWithInterest: interest.plus(principal).toNumber(),
    elapsedDays: cycle.graceDays,
    paymentDateIso: cycle.paymentDateIso,
  };
}

/**
 * Computes a complete offline French-method installment simulation mirroring backend
 * FinancialEngine.java and CommercialCalendar.java down to exact centavos.
 *
 * @param input Principal, installment count, rate specification, and store billing cycle config.
 * @returns InstallmentSimulationResponse identical in structure to the backend API output.
 */
export function simulateOfflineFinancialPlan(
  input: OfflineSimulationInput,
): InstallmentSimulationResponse {
  const initialPrincipal = roundFinancial(Number.isFinite(input.amount) ? Math.max(0, input.amount) : 0, 2);
  const n = Math.max(1, Math.trunc(input.installments));
  const applyGrace = input.applyGracePeriod !== false;
  const purchase = parseLocalParts(input.purchaseDateTime);
  const cycle = resolveCommercialCycle(input.purchaseDateTime, input.cutoffDay, input.cutoffTime, input.paymentDay);
  const days = applyGrace ? cycle.graceDays : 0;
  const rate = (horizon: number) =>
    effectiveRate(input.rateDecimal, input.rateType, input.ratePeriod, input.capDays, horizon);
  const zero = new FinancialDecimal(0);
  const capitalizedPrincipal = roundFinancial(initialPrincipal.times(rate(days).plus(1)), 2);
  const graceInterest = capitalizedPrincipal.minus(initialPrincipal);
  const tem = rate(30);
  const paymentFactor = tem.isZero() ? new FinancialDecimal(n) : tem.plus(1).pow(-n).neg().plus(1).div(tem);
  const constantInstallment = n === 1
    ? roundFinancial(capitalizedPrincipal.times(tem.plus(1)), 2)
    : roundFinancial(capitalizedPrincipal.div(paymentFactor), 2);
  const schedule: InstallmentScheduleItem[] = applyGrace
    ? [{
        period: 0,
        dueDate: cycle.paymentDateIso,
        isGrace: true,
        interest: graceInterest.toNumber(),
        amortization: 0,
        payment: 0,
        balance: capitalizedPrincipal.toNumber(),
      }]
    : [];

  let balance = capitalizedPrincipal;
  let totalInterest = graceInterest;
  let totalPayable = zero;
  for (let k = 1; k <= n; k += 1) {
    const due = applyGrace
      ? addMonthsClampedYmd(cycle.paymentYear, cycle.paymentMonth, cycle.paymentDay, k)
      : addMonthsClampedYmd(purchase.year, purchase.month, purchase.day, k);
    const interest = roundFinancial(balance.times(tem), 2);
    const amortization = k === n
      ? balance
      : FinancialDecimal.min(balance, FinancialDecimal.max(zero, constantInstallment.minus(interest)));
    const payment = amortization.plus(interest);
    balance = balance.minus(amortization);
    totalInterest = totalInterest.plus(interest);
    totalPayable = totalPayable.plus(payment);
    schedule.push({
      period: k,
      dueDate: `${due.year}-${pad2(due.month)}-${pad2(due.day)}`,
      isGrace: false,
      interest: interest.toNumber(),
      amortization: amortization.toNumber(),
      payment: payment.toNumber(),
      balance: balance.toNumber(),
    });
  }

  const originDate = `${purchase.year}-${pad2(purchase.month)}-${pad2(purchase.day)}`;
  const tcea = cashFlowAnnualRate(initialPrincipal.toNumber(), originDate, schedule);
  const displayRates = { tea: decimalPercent(rate(360)), tem: decimalPercent(tem), tcea: decimalPercent(tcea) };
  const principalText = applyGrace
    ? `P' = ${initialPrincipal.toFixed(2)} * (1 + TED)^${days} = ${capitalizedPrincipal.toFixed(2)}`
    : `P = ${initialPrincipal.toFixed(2)} (sin gracia)`;
  return {
    currency: input.currency,
    firstPaymentDate: schedule.find((row) => !row.isGrace)?.dueDate ?? cycle.paymentDateIso,
    cutOffDateTime: cycle.cutOffDateTimeIso,
    graceDays: days,
    tem: roundFinancial(tem, 10).toNumber(),
    tcea: roundFinancial(tcea, 10).toNumber(),
    displayRates,
    capitalizedPrincipal: capitalizedPrincipal.toNumber(),
    constantInstallment: constantInstallment.toNumber(),
    totalPayable: totalPayable.toNumber(),
    totalInterest: totalInterest.toNumber(),
    formulaSummary: `${principalText} · TEM = ${displayRates.tem} % · R = ${constantInstallment.toFixed(2)}`,
    schedule,
  };
}

interface CycleResolution {
  cutOffDateTimeIso: string;
  paymentYear: number;
  paymentMonth: number;
  paymentDay: number;
  paymentDateIso: string;
  graceDays: number;
}

function resolveCommercialCycle(
  purchaseDateTime: string,
  cutoffDay: number,
  cutoffTime: string,
  paymentDay: number,
): CycleResolution {
  const safeCutoffDay = clampCycleDay(cutoffDay, 28);
  const safePaymentDay = clampCycleDay(paymentDay, 30);
  const p = parseLocalParts(purchaseDateTime);
  const [cutHour, cutMinute, cutSecond] = parseTimeParts(cutoffTime);

  const candidateCutoff = {
    year: p.year,
    month: p.month,
    day: safeCutoffDay,
    hour: cutHour,
    minute: cutMinute,
    second: cutSecond,
  };

  const isAfterCutoff = compareParts(p, candidateCutoff) > 0;
  const effectiveCutoff = isAfterCutoff
    ? addMonthsClampedYmd(p.year, p.month, safeCutoffDay, 1)
    : { year: p.year, month: p.month, day: safeCutoffDay };

  const paymentYmd =
    safePaymentDay <= safeCutoffDay
      ? addMonthsClampedYmd(effectiveCutoff.year, effectiveCutoff.month, safePaymentDay, 1)
      : {
          year: effectiveCutoff.year,
          month: effectiveCutoff.month,
          day: Math.min(safePaymentDay, daysInMonth(effectiveCutoff.year, effectiveCutoff.month)),
        };

  const purchaseUtc = Date.UTC(p.year, p.month - 1, p.day);
  const paymentUtc = Date.UTC(paymentYmd.year, paymentYmd.month - 1, paymentYmd.day);
  const graceDays = Math.max(0, Math.round((paymentUtc - purchaseUtc) / 86400000));

  return {
    cutOffDateTimeIso: `${effectiveCutoff.year}-${pad2(effectiveCutoff.month)}-${pad2(effectiveCutoff.day)}T${pad2(cutHour)}:${pad2(cutMinute)}:${pad2(cutSecond)}`,
    paymentYear: paymentYmd.year,
    paymentMonth: paymentYmd.month,
    paymentDay: safePaymentDay,
    paymentDateIso: `${paymentYmd.year}-${pad2(paymentYmd.month)}-${pad2(paymentYmd.day)}`,
    graceDays,
  };
}

function clampCycleDay(day: number, maxDay = 30): number {
  if (!Number.isFinite(day)) {
    return 1;
  }
  return Math.min(maxDay, Math.max(1, Math.trunc(day)));
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function parseLocalParts(input: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(
    (input ?? '').trim(),
  );
  if (!match) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
    };
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: match[4] ? Number(match[4]) : 0,
    minute: match[5] ? Number(match[5]) : 0,
    second: match[6] ? Number(match[6]) : 0,
  };
}

function parseTimeParts(timeStr: string): [number, number, number] {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec((timeStr ?? '').trim());
  if (!match) {
    return [23, 59, 0];
  }
  return [Number(match[1]), Number(match[2]), match[3] ? Number(match[3]) : 0];
}

function compareParts(
  a: { year: number; month: number; day: number; hour: number; minute: number; second: number },
  b: { year: number; month: number; day: number; hour: number; minute: number; second: number },
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  if (a.day !== b.day) return a.day - b.day;
  if (a.hour !== b.hour) return a.hour - b.hour;
  if (a.minute !== b.minute) return a.minute - b.minute;
  return a.second - b.second;
}

function addMonthsYmd(
  year: number,
  month: number,
  day: number,
  monthsToAdd: number,
): { year: number; month: number; day: number } {
  const zeroIndexed = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(zeroIndexed / 12);
  const targetMonth = (((zeroIndexed % 12) + 12) % 12) + 1;
  return { year: targetYear, month: targetMonth, day };
}

function addMonthsClampedYmd(
  year: number,
  month: number,
  day: number,
  monthsToAdd: number,
): { year: number; month: number; day: number } {
  const base = addMonthsYmd(year, month, day, monthsToAdd);
  const maxDay = new Date(base.year, base.month, 0).getDate();
  return { year: base.year, month: base.month, day: Math.min(day, maxDay) };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}
