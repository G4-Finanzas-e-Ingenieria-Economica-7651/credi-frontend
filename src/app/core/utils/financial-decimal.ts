import Decimal from 'decimal.js';
import type { RatePeriod, RateType } from '../models/domain.models';

export const FinancialDecimal = Decimal.clone({ precision: 50, rounding: Decimal.ROUND_HALF_EVEN });

const PERIOD_DAYS: Record<RatePeriod, number> = {
  DIARIA: 1,
  QUINCENAL: 15,
  MENSUAL: 30,
  TRIMESTRAL: 90,
  SEMESTRAL: 180,
  ANUAL: 360,
};

export function roundFinancial(value: Decimal.Value, places: number): Decimal {
  return new FinancialDecimal(value).toDecimalPlaces(places, Decimal.ROUND_HALF_UP);
}

export function decimalPercent(value: Decimal.Value, places = 7): string {
  return new FinancialDecimal(value).times(100).toFixed(places, Decimal.ROUND_HALF_UP);
}

export function effectiveRate(
  rate: Decimal.Value,
  type: RateType,
  period: RatePeriod,
  capDays: number | null | undefined,
  days: number,
): Decimal {
  const stated = new FinancialDecimal(rate);
  if (days <= 0 || !stated.isFinite() || !stated.gt(0)) {
    return new FinancialDecimal(0);
  }
  const periodDays = PERIOD_DAYS[period] ?? 360;
  const interval = type === 'EFECTIVA' ? periodDays : capDays && capDays > 0 ? capDays : 1;
  const perInterval = type === 'EFECTIVA' ? stated : stated.times(interval).div(periodDays);
  return days === interval
    ? perInterval
    : perInterval.plus(1).pow(new FinancialDecimal(days).div(interval)).minus(1);
}

export function rateFraction(percent: number): number {
  return Number.isFinite(percent) ? roundFinancial(new FinancialDecimal(percent).div(100), 10).toNumber() : 0;
}

export function computePreviewRates(
  type: RateType,
  period: RatePeriod,
  percent: number,
  capDays?: number | null,
) {
  const rate = rateFraction(percent);
  const ted = effectiveRate(rate, type, period, capDays, 1);
  const tem = effectiveRate(rate, type, period, capDays, 30);
  const tea = effectiveRate(rate, type, period, capDays, 360);
  return {
    ted: ted.toNumber(),
    tem: tem.toNumber(),
    tea: tea.toNumber(),
    displayRates: { ted: decimalPercent(ted), tem: decimalPercent(tem), tea: decimalPercent(tea) },
  };
}
