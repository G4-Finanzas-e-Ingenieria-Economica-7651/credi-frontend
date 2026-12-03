import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorPayload, CurrencyCode } from '../models/domain.models';
import { FinancialDecimal, rateFraction } from './financial-decimal';

export { computePreviewRates } from './financial-decimal';

/**
 * Default local product fallback photograph served from public/assets/products.
 */
export const DEFAULT_PRODUCT_IMAGE_URL = '/assets/products/default-product.jpg';

/**
 * Formats a numeric monetary value using the Peruvian paper-ledger convention.
 *
 * @param amount Monetary amount to display.
 * @param currency Currency code ('PEN' -> 'S/', 'USD' -> 'US$').
 * @returns Formatted monetary string such as 'S/ 1,234.50'.
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  currency: CurrencyCode = 'PEN',
): string {
  const num = typeof amount === 'string' ? Number(amount) : (amount ?? 0);
  const finite = Number.isFinite(num) ? num : 0;
  const safe = Math.abs(finite) < 0.005 ? 0 : finite;
  const prefix = currency === 'USD' ? 'US$' : 'S/';
  return `${prefix} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats a decimal interest rate (e.g. 0.014245748) as a percentage string.
 *
 * @param decimalRate Rate expressed as a decimal fraction.
 * @param decimals Number of fractional digits to display (default 7 for TEM/TED rigor).
 * @returns Formatted percentage string such as '1.4245748 %'.
 */
export function formatRatePercent(
  decimalRate: number | null | undefined,
  decimals = 7,
): string {
  const safe = decimalRate !== null && decimalRate !== undefined && Number.isFinite(decimalRate)
    ? decimalRate
    : 0;
  // Percent formatting scales the decimal fraction and rounds it once using HALF_UP.
  const fractionDigits = Math.trunc(decimals) || 0;
  const percent = (safe || 0).toLocaleString('en-US', {
    style: 'percent',
    useGrouping: false,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  return percent.replace(/%$/, ' %');
}

/**
 * Converts a UI percentage input (e.g. 18.50) into an API decimal fraction (0.185).
 *
 * @param percentValue Rate percentage entered by the user.
 * @returns Decimal representation expected by backend BigDecimal endpoints.
 */
export function toDecimalRate(percentValue: number): number {
  return rateFraction(percentValue);
}

/**
 * Converts a backend decimal fraction (e.g. 0.185) into a UI percentage number (18.5).
 *
 * @param decimalValue Decimal rate received from the backend API.
 * @returns Percentage value for display or form binding.
 */
export function toPercentRate(decimalValue: number | null | undefined): number {
  if (decimalValue === null || decimalValue === undefined || !Number.isFinite(decimalValue)) {
    return 0;
  }
  return new FinancialDecimal(decimalValue).times(100).toNumber();
}

/**
 * Formats an ISO date or timestamp string into DD/MM/YYYY.
 *
 * @param isoValue ISO date ('2026-11-05') or ISO timestamp ('2026-11-05T23:59:00').
 * @returns Peruvian formatted date string or '-' when absent.
 */
export function formatDateDDMMYYYY(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return '-';
  }
  const datePart = isoValue.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) {
    return isoValue;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Formats an ISO datetime string into DD/MM/YYYY HH:mm.
 *
 * @param isoValue ISO datetime string.
 * @returns Formatted date and 24-hour time string.
 */
export function formatDateTimeDDMMYYYY(isoValue: string | null | undefined): string {
  if (!isoValue) {
    return '-';
  }
  const dateFormatted = formatDateDDMMYYYY(isoValue);
  const timeMatch = /T(\d{2}:\d{2})/.exec(isoValue);
  return timeMatch ? `${dateFormatted} ${timeMatch[1]}` : dateFormatted;
}

/**
 * Resolves the display image URL for a catalog product, falling back to the local JPG asset.
 *
 * @param imageUrl Stored image URL from backend API.
 * @param _code Optional product code retained for call-site compatibility.
 * @returns Safe relative or data/API image URL.
 */
export function resolveProductImageUrl(
  imageUrl: string | null | undefined,
  _code?: string | null,
): string {
  void _code;
  if (imageUrl && imageUrl.trim().length > 0 && !imageUrl.trim().toLowerCase().endsWith('.svg')) {
    return imageUrl;
  }
  return DEFAULT_PRODUCT_IMAGE_URL;
}

/**
 * Extracts a user-facing Spanish error message from an HTTP failure.
 *
 * @param err Unknown error caught by a component subscription.
 * @param fallback Default Spanish message if the payload carries no detail.
 * @returns Clear error message safe to display in UI banners.
 */
export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'No se pudo conectar con el servidor de Credi. Verifica tu conexión.';
    }
    const payload = err.error as Partial<ApiErrorPayload> | string | null;
    if (typeof payload === 'string' && payload.trim().length > 0) {
      return payload;
    }
    if (payload && typeof payload === 'object') {
      if (payload.fieldErrors && Object.keys(payload.fieldErrors).length > 0) {
        const firstFieldMsg = Object.values(payload.fieldErrors)[0];
        if (firstFieldMsg) {
          return firstFieldMsg;
        }
      }
      if (payload.message && payload.message.trim().length > 0) {
        return payload.message;
      }
    }
  }
  return fallback;
}
