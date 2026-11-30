import { AccountStatement, CutoffDetail, PaymentReceipt } from '../models/domain.models';
import { formatCurrency, formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from './format.util';

/**
 * Normalizes a Peruvian mobile number into international 51XXXXXXXXX digits for wa.me links.
 *
 * @param phone Raw phone string such as '+51 987 654 321' or '987654321'.
 * @returns Clean numeric string prefixed with '51' when 9 local digits are provided.
 */
export function normalizePeruvianPhone(phone: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`;
  }
  return digits;
}

/**
 * Builds a prefilled WhatsApp click-to-chat URL.
 *
 * @param phone Destination mobile phone number.
 * @param message Plaintext summary to prefill in WhatsApp.
 * @returns Encoded https://wa.me URL.
 */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizePeruvianPhone(phone);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${normalized}?text=${encodedText}`;
}

/**
 * Formats a cutoff payment list summary for WhatsApp delivery.
 *
 * @param detail Detailed cutoff statement for a client.
 * @returns Concise message listing cutoff date, payment deadline, and total due.
 */
export function buildCutoffWhatsAppMessage(detail: CutoffDetail): string {
  const cutoffDate = formatDateDDMMYYYY(detail.cutoffDateTime);
  const dueDate = formatDateDDMMYYYY(detail.paymentDueDate);
  const total = formatCurrency(detail.totalPayable, detail.currency);
  return (
    `Hola ${detail.clientName}, te compartimos tu lista de pago de ${detail.storeName}.\n` +
    `Corte: ${cutoffDate} · Pagar hasta: ${dueDate}.\n` +
    `Total a pagar: ${total} (mora: ${formatCurrency(detail.lateFeeInterest, detail.currency)}).\n` +
    `Recuerda que no se aceptan pagos parciales (Art. 1221 C.C.).`
  );
}

/**
 * Formats an account statement summary for WhatsApp delivery.
 *
 * @param statement Client account statement.
 * @returns Plaintext message with legal Art. 1257 breakdown and available credit.
 */
export function buildStatementWhatsAppMessage(statement: AccountStatement): string {
  const total = formatCurrency(statement.totalDueToday, statement.client.currency);
  const mora = formatCurrency(statement.imputationBreakdown.mora, statement.client.currency);
  const comp = formatCurrency(statement.imputationBreakdown.interesCompensatorio, statement.client.currency);
  const cap = formatCurrency(statement.imputationBreakdown.capital, statement.client.currency);
  const upcomingTotal = statement.upcomingCutoffsTotal ?? 0;
  const upcomingDue = statement.nextUpcomingDueDate
    ? ` (Vence ${formatDateDDMMYYYY(statement.nextUpcomingDueDate)})`
    : '';
  const upcomingLine =
    upcomingTotal > 0
      ? `Por vencer${upcomingDue}: ${formatCurrency(upcomingTotal, statement.client.currency)}.\n`
      : '';
  return (
    `Hola ${statement.client.fullName}, estado de cuenta en ${statement.storeName}:\n` +
    `Total exigible hoy: ${total} (Mora: ${mora}, Interés: ${comp}, Capital: ${cap}).\n` +
    upcomingLine +
    `Crédito disponible: ${formatCurrency(statement.availableCredit, statement.client.currency)}.\n` +
    `Pago total obligatorio en tienda.`
  );
}

/**
 * Formats an official payment receipt summary for WhatsApp delivery.
 *
 * @param receipt Payment confirmation receipt returned by /api/store/payments.
 * @returns Plaintext confirmation message with Art. 1257 allocation breakdown.
 */
export function buildPaymentReceiptWhatsAppMessage(receipt: PaymentReceipt): string {
  const folio = receipt.receiptCode || receipt.paymentId;
  const paid = formatCurrency(receipt.allocation.total, receipt.currency);
  const when = formatDateTimeDDMMYYYY(receipt.paymentDateTime);
  const avail = formatCurrency(receipt.availableCreditAfterPayment, receipt.currency);
  return (
    `Comprobante Credi · ${folio} · ${receipt.storeName}\n` +
    `Cliente: ${receipt.clientName} (${receipt.clientCode})\n` +
    `Fecha: ${when} · Medio: ${receipt.paymentMethod}\n` +
    `Pago total recibido: ${paid}\n` +
    `Imputación (Art. 1257 C.C.): Mora ${formatCurrency(receipt.allocation.mora, receipt.currency)}, ` +
    `Interés ${formatCurrency(receipt.allocation.interesCompensatorio, receipt.currency)}, ` +
    `Capital ${formatCurrency(receipt.allocation.capital, receipt.currency)}.\n` +
    `Nuevo disponible: ${avail}.`
  );
}
