import {
  CurrencyCode,
  InstallmentScheduleItem,
  InstallmentSimulationResponse,
  RatePeriod,
  RateType,
} from '../models/domain.models';

const PERIOD_DAYS: Record<RatePeriod, number> = {
  DIARIA: 1,
  QUINCENAL: 15,
  MENSUAL: 30,
  TRIMESTRAL: 90,
  SEMESTRAL: 180,
  ANUAL: 360,
};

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
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = Math.pow(10, scale);
  const sign = value < 0 ? -1 : 1;
  const scaled = Number((Math.abs(value) * factor).toPrecision(14));
  return (sign * Math.floor(scaled + 0.5)) / factor;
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
  if (targetDays <= 0 || rateDecimal <= 0 || !Number.isFinite(rateDecimal)) {
    return 0;
  }
  const periodDays = PERIOD_DAYS[ratePeriod] ?? 360;
  if (rateType === 'EFECTIVA') {
    if (targetDays === periodDays) {
      return rateDecimal;
    }
    const raw = Math.pow(1 + rateDecimal, targetDays / periodDays) - 1;
    return Number(raw.toPrecision(12));
  }
  const effectiveCapDays = capDays && capDays > 0 ? capDays : 1;
  const periodsPerRate = periodDays / effectiveCapDays;
  if (targetDays === effectiveCapDays) {
    return rateDecimal / periodsPerRate;
  }
  const raw = Math.pow(1 + rateDecimal / periodsPerRate, targetDays / effectiveCapDays) - 1;
  return Number(raw.toPrecision(12));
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
  const flows = schedule
    .filter((row) => !row.isGrace && row.payment > 0)
    .map((row) => ({ amount: row.payment, t: daysBetweenYmd(originDateIso, row.dueDate) / 360 }));
  const total = flows.reduce((sum, f) => sum + f.amount, 0);
  if (!(initialPrincipal > 0) || flows.length === 0 || total <= initialPrincipal) {
    return 0;
  }
  const f = (r: number) =>
    flows.reduce((sum, c) => sum + c.amount / Math.pow(1 + r, c.t), 0) - initialPrincipal;
  const df = (r: number) =>
    flows.reduce((sum, c) => sum - (c.t * c.amount) / Math.pow(1 + r, c.t + 1), 0);

  let low = 0;
  let high = 1;
  for (let i = 0; i < 100 && f(high) > 0; i += 1) {
    high *= 2;
  }
  let r = (low + high) / 2;
  for (let i = 0; i < 100; i += 1) {
    const value = f(r);
    if (Math.abs(value) < 1e-13) {
      break;
    }
    if (value > 0) {
      low = r;
    } else {
      high = r;
    }
    const slope = df(r);
    const next = slope !== 0 ? r - value / slope : NaN;
    r = next > low && next < high ? next : (low + high) / 2;
    if (high - low < 1e-13) {
      break;
    }
  }
  return roundHalfUp(r, 10);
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
  const factor = toEffectiveRateForDays(
    input.rateDecimal,
    input.rateType,
    input.ratePeriod,
    input.capDays,
    cycle.graceDays,
  );
  const interest = roundHalfUp(principal * factor, 2);
  return {
    principal,
    interest,
    totalWithInterest: roundHalfUp(principal + interest, 2),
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
  const initialPrincipal = roundHalfUp(Math.max(0, input.amount), 2);
  const n = Math.max(2, Math.trunc(input.installments));
  const applyGrace = input.applyGracePeriod !== false;
  const purchaseParts = parseLocalParts(input.purchaseDateTime);
  const cycle = resolveCommercialCycle(
    input.purchaseDateTime,
    input.cutoffDay,
    input.cutoffTime,
    input.paymentDay,
  );

  const effectiveGraceDays = applyGrace ? cycle.graceDays : 0;
  const graceEffective = applyGrace
    ? toEffectiveRateForDays(
        input.rateDecimal,
        input.rateType,
        input.ratePeriod,
        input.capDays,
        effectiveGraceDays,
      )
    : 0;
  const graceFactor = 1 + graceEffective;
  const capitalizedPrincipal = applyGrace
    ? roundHalfUp(initialPrincipal * graceFactor, 2)
    : initialPrincipal;
  const graceInterest = applyGrace
    ? roundHalfUp(capitalizedPrincipal - initialPrincipal, 2)
    : 0;

  const temRaw = toEffectiveRateForDays(
    input.rateDecimal,
    input.rateType,
    input.ratePeriod,
    input.capDays,
    30,
  );
  const temPersisted = roundHalfUp(temRaw, 10);

  let constantInstallment: number;
  if (temRaw === 0) {
    constantInstallment = roundHalfUp(capitalizedPrincipal / n, 2);
  } else if (n === 1) {
    constantInstallment = roundHalfUp(
      capitalizedPrincipal + roundHalfUp(capitalizedPrincipal * temRaw, 2),
      2,
    );
  } else {
    const pow = Math.pow(1 + temRaw, n);
    constantInstallment = roundHalfUp((capitalizedPrincipal * (temRaw * pow)) / (pow - 1), 2);
  }

  const schedule: InstallmentScheduleItem[] = applyGrace
    ? [
        {
          period: 0,
          dueDate: cycle.paymentDateIso,
          isGrace: true,
          interest: graceInterest,
          amortization: 0,
          payment: 0,
          balance: capitalizedPrincipal,
        },
      ]
    : [];

  let balance = capitalizedPrincipal;
  let installmentInterestSum = 0;
  let totalPayable = 0;

  for (let k = 1; k <= n; k += 1) {
    const due = applyGrace
      ? addMonthsClampedYmd(cycle.paymentYear, cycle.paymentMonth, cycle.paymentDay, k)
      : addMonthsClampedYmd(purchaseParts.year, purchaseParts.month, purchaseParts.day, k);
    const dueDate = `${due.year}-${pad2(due.month)}-${pad2(due.day)}`;
    const interest = temRaw === 0 ? 0 : roundHalfUp(balance * temRaw, 2);

    let amort: number;
    let payment: number;
    if (k < n) {
      const candidateAmort = roundHalfUp(constantInstallment - interest, 2);
      if (candidateAmort >= balance) {
        amort = balance;
        payment = roundHalfUp(amort + interest, 2);
        balance = 0;
      } else {
        amort = Math.max(0, candidateAmort);
        payment = constantInstallment;
        balance = roundHalfUp(balance - amort, 2);
      }
    } else {
      amort = balance;
      payment = roundHalfUp(amort + interest, 2);
      balance = 0;
    }

    installmentInterestSum = roundHalfUp(installmentInterestSum + interest, 2);
    totalPayable = roundHalfUp(totalPayable + payment, 2);

    schedule.push({
      period: k,
      dueDate,
      isGrace: false,
      interest,
      amortization: amort,
      payment,
      balance,
    });
  }

  const totalInterest = roundHalfUp(graceInterest + installmentInterestSum, 2);
  const firstInstallmentDue = schedule.find((row) => !row.isGrace)?.dueDate ?? cycle.paymentDateIso;

  const formulaSummary = applyGrace
    ? `P' = ${initialPrincipal.toFixed(2)} * (1 + TED)^${effectiveGraceDays} = ${capitalizedPrincipal.toFixed(2)}` +
      ` · TEM = ${(temPersisted * 100).toFixed(7)}% · R = ${constantInstallment.toFixed(2)}`
    : `P = ${initialPrincipal.toFixed(2)} (sin gracia)` +
      ` · TEM = ${(temPersisted * 100).toFixed(7)}% · R = ${constantInstallment.toFixed(2)}`;

  return {
    currency: input.currency,
    firstPaymentDate: firstInstallmentDue,
    cutOffDateTime: cycle.cutOffDateTimeIso,
    graceDays: effectiveGraceDays,
    tem: temPersisted,
    tcea: calculateCashFlowTcea(initialPrincipal, input.purchaseDateTime.slice(0, 10), schedule),
    capitalizedPrincipal,
    constantInstallment,
    totalPayable,
    totalInterest,
    formulaSummary,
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
    paymentDay: paymentYmd.day,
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
