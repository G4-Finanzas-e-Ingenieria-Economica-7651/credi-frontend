import { CurrencyCode, PaymentMethod } from '../../core/models/domain.models';
import { formatCurrency } from '../../core/utils/format.util';

/**
 * Resolved commercial cycle preview computed under Credi's 360/30 calendar rules.
 */
export interface CyclePreviewResult {
  isAfterCutoff: boolean;
  cutoffDateDDMM: string;
  cutoffDateDDMMYYYY: string;
  paymentDateDDMMYYYY: string;
  firstInstallmentDateDDMMYYYY: string;
  graceDays: number;
}

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/**
 * Formats an ISO date or timestamp string into short Peruvian DD/MM format.
 *
 * @param isoValue ISO date ('2026-11-05') or timestamp string.
 * @returns Short date string such as '05/11', or '-' when absent.
 */
export function formatShortDateDDMM(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return '-';
  }
  const datePart = isoValue.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) {
    return isoValue;
  }
  return `${parts[2]}/${parts[1]}`;
}

/**
 * Formats a Date object as a local 'YYYY-MM-DDTHH:mm' value suitable for datetime-local inputs.
 *
 * @param date Target local Date instance (defaults to current time).
 * @returns Local ISO datetime minute-precision string.
 */
export function toLocalDateTimeInputValue(date: Date = new Date()): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Translates PaymentMethod API enums into user-friendly Spanish tender labels.
 *
 * @param method PaymentMethod enum ('EFECTIVO' | 'YAPE_PLIN' | 'POS').
 * @returns Clean Spanish label.
 */
export function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'EFECTIVO':
      return 'Efectivo';
    case 'YAPE_PLIN':
      return 'Yape / Plin';
    case 'POS':
      return 'POS';
  }
}

/**
 * Computes uppercase two-letter initials from a person's full name.
 *
 * @param fullName Full name string.
 * @returns Two-letter uppercase initials fallback to 'CL'.
 */
export function getInitials(fullName: string): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase() || 'CL';
}

/**
 * Normalizes text removing diacritical marks for accent-insensitive search and category matching.
 *
 * @param value Raw string value.
 * @returns Lowercase trimmed ASCII-folded string.
 */
export function normalizeText(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Formats an installment summary label, highlighting an adjusted final installment when it
 * differs from the constant installment by at least one centavo.
 *
 * @param installments Total number of installments.
 * @param constantInstallment Base constant installment amount.
 * @param lastInstallment Optional final installment amount from the schedule.
 * @param currency Currency code ('PEN' or 'USD').
 * @returns Label such as '3 x S/ 10.92 (últ. S/ 10.91)' or '3 x S/ 10.92'.
 */
export function formatInstallmentPlanLabel(
  installments: number,
  constantInstallment: number,
  lastInstallment?: number | null,
  currency: CurrencyCode = 'PEN',
): string {
  const safeCount = Number.isFinite(installments) ? Math.max(1, Math.trunc(installments)) : 1;
  const baseLabel = `${safeCount} x ${formatCurrency(constantInstallment, currency)}`;
  if (
    safeCount > 1 &&
    lastInstallment !== null &&
    lastInstallment !== undefined &&
    Number.isFinite(lastInstallment)
  ) {
    const baseCents = Math.round(constantInstallment * 100);
    const lastCents = Math.round(lastInstallment * 100);
    if (Math.abs(lastCents - baseCents) >= 1) {
      return `${baseLabel} (últ. ${formatCurrency(lastInstallment, currency)})`;
    }
  }
  return baseLabel;
}

/**
 * Resolves the billing cut-off, scheduled payment date, first installment date, and grace days
 * mirroring backend CommercialCalendar.resolveCycleForPurchase logic.
 *
 * @param purchaseDateTime Purchase timestamp string ('YYYY-MM-DDTHH:mm[:ss]') or Date instance.
 * @param cutoffDay Monthly cut-off day between 1 and 28.
 * @param cutoffTime Cut-off time string ('HH:mm' or 'HH:mm:ss').
 * @param paymentDay Monthly payment day between 1 and 30.
 * @returns Preview dates and grace day count for UI feedback prior to submission.
 */
export function resolveCyclePreview(
  purchaseDateTime: string | Date,
  cutoffDay: number,
  cutoffTime: string,
  paymentDay: number,
): CyclePreviewResult {
  const safeCutoffDay = clampCycleDay(cutoffDay, 28);
  const safePaymentDay = clampCycleDay(paymentDay, 30);
  const p = parseLocalDateParts(purchaseDateTime);
  const [cutHour, cutMinute, cutSecond] = parseTimeParts(cutoffTime);

  const candidateCutoff: LocalDateParts = {
    year: p.year,
    month: p.month,
    day: safeCutoffDay,
    hour: cutHour,
    minute: cutMinute,
    second: cutSecond,
  };

  const isAfterCutoff = compareLocalParts(p, candidateCutoff) > 0;
  const effectiveCutoff = isAfterCutoff
    ? addMonthsClamped(candidateCutoff.year, candidateCutoff.month, safeCutoffDay, 1)
    : { year: candidateCutoff.year, month: candidateCutoff.month, day: safeCutoffDay };

  const paymentYmd =
    safePaymentDay <= safeCutoffDay
      ? addMonthsClamped(effectiveCutoff.year, effectiveCutoff.month, safePaymentDay, 1)
      : {
          year: effectiveCutoff.year,
          month: effectiveCutoff.month,
          day: Math.min(safePaymentDay, daysInMonth(effectiveCutoff.year, effectiveCutoff.month)),
        };

  const firstInstallmentYmd = addMonthsClamped(
    paymentYmd.year,
    paymentYmd.month,
    safePaymentDay,
    1,
  );

  const purchaseUtc = Date.UTC(p.year, p.month - 1, p.day);
  const paymentUtc = Date.UTC(paymentYmd.year, paymentYmd.month - 1, paymentYmd.day);
  const graceDays = Math.max(0, Math.round((paymentUtc - purchaseUtc) / 86400000));

  return {
    isAfterCutoff,
    cutoffDateDDMM: `${pad2(effectiveCutoff.day)}/${pad2(effectiveCutoff.month)}`,
    cutoffDateDDMMYYYY: `${pad2(effectiveCutoff.day)}/${pad2(effectiveCutoff.month)}/${effectiveCutoff.year}`,
    paymentDateDDMMYYYY: `${pad2(paymentYmd.day)}/${pad2(paymentYmd.month)}/${paymentYmd.year}`,
    firstInstallmentDateDDMMYYYY: `${pad2(firstInstallmentYmd.day)}/${pad2(firstInstallmentYmd.month)}/${firstInstallmentYmd.year}`,
    graceDays,
  };
}

/**
 * Clamps a commercial cycle day into [1, maxDay] (default 30 for paymentDay, 28 for cutoffDay).
 */
export function clampCycleDay(day: number, maxDay = 30): number {
  if (!Number.isFinite(day)) {
    return 1;
  }
  return Math.min(maxDay, Math.max(1, Math.trunc(day)));
}

/**
 * Adds months from a target anchor day and clamps to the destination month's end (e.g. Feb 28/29).
 */
export function addMonthsClamped(
  year: number,
  month: number,
  day: number,
  monthsToAdd: number,
): { year: number; month: number; day: number } {
  const zeroIndexed = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(zeroIndexed / 12);
  const targetMonth = (((zeroIndexed % 12) + 12) % 12) + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return { year: targetYear, month: targetMonth, day: clampedDay };
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function parseLocalDateParts(input: string | Date): LocalDateParts {
  if (input instanceof Date) {
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
      hour: input.getHours(),
      minute: input.getMinutes(),
      second: input.getSeconds(),
    };
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(input.trim());
  if (!match) {
    return parseLocalDateParts(new Date());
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

function compareLocalParts(a: LocalDateParts, b: LocalDateParts): number {
  const fields: (keyof LocalDateParts)[] = ['year', 'month', 'day', 'hour', 'minute', 'second'];
  for (const key of fields) {
    if (a[key] !== b[key]) {
      return a[key] - b[key];
    }
  }
  return 0;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}
