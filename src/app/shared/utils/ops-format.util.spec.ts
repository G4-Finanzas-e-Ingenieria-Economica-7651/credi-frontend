/**
 * Unit test suite for shared operational formatting and 360/30 billing cycle preview utilities.
 * Covers short dates, payment method labels, initials, accent normalization, and cutoff rollovers.
 */
import {
  addMonthsClamped,
  clampCycleDay,
  formatInstallmentPlanLabel,
  formatPaymentMethodLabel,
  formatShortDateDDMM,
  getInitials,
  normalizeText,
  resolveCyclePreview,
  toLocalDateTimeInputValue,
} from './ops-format.util';

describe('ops-format.util', () => {
  describe('GoodPathTests', () => {
    it('should format ISO date into short DD/MM and Date into datetime-local input value', () => {
      // Arrange
      const iso = '2026-11-05T10:15:00';
      const localDate = new Date(2026, 10, 5, 9, 7);

      // Act
      const shortDate = formatShortDateDDMM(iso);
      const inputVal = toLocalDateTimeInputValue(localDate);

      // Assert
      expect(shortDate).toBe('05/11');
      expect(inputVal).toBe('2026-11-05T09:07');
    });

    it('should translate PaymentMethod enums to Spanish labels', () => {
      // Arrange
      const methods = ['EFECTIVO', 'YAPE_PLIN', 'POS'] as const;

      // Act
      const labels = methods.map((m) => formatPaymentMethodLabel(m));

      // Assert
      expect(labels).toEqual(['Efectivo', 'Yape / Plin', 'POS']);
    });

    it('should compute cycle preview before and after cutoff including same-month payment day', () => {
      // Arrange
      const beforeCutoff = '2026-11-10T18:00:00';
      const afterCutoff = '2026-11-26T10:00:00';

      // Act
      const before = resolveCyclePreview(beforeCutoff, 25, '23:59', 5);
      const after = resolveCyclePreview(afterCutoff, 25, '23:59', 5);
      const sameMonthPay = resolveCyclePreview(new Date(2026, 9, 10, 14, 0, 0), 15, '23:59:00', 25);

      // Assert
      expect(before.isAfterCutoff).toBeFalse();
      expect(before.cutoffDateDDMMYYYY).toBe('25/11/2026');
      expect(before.paymentDateDDMMYYYY).toBe('05/12/2026');
      expect(before.firstInstallmentDateDDMMYYYY).toBe('05/01/2027');
      expect(before.graceDays).toBe(25);

      expect(after.isAfterCutoff).toBeTrue();
      expect(after.cutoffDateDDMMYYYY).toBe('25/12/2026');
      expect(after.paymentDateDDMMYYYY).toBe('05/01/2027');

      expect(sameMonthPay.isAfterCutoff).toBeFalse();
      expect(sameMonthPay.paymentDateDDMMYYYY).toBe('25/10/2026');
    });

    it('should format installment plan labels with adjusted final installment and clamp paymentDay 30 across Feb', () => {
      // Arrange
      const penAdjusted = formatInstallmentPlanLabel(3, 10.92, 10.91, 'PEN');
      const usdEqual = formatInstallmentPlanLabel(4, 25.0, 25.0, 'USD');
      const noLast = formatInstallmentPlanLabel(2, 15.5, null, 'PEN');

      // Act
      const febNonLeap = addMonthsClamped(2027, 1, 30, 1);
      const febLeap = addMonthsClamped(2028, 1, 30, 1);
      const marReturn = addMonthsClamped(2027, 1, 30, 2);
      const febCycle = resolveCyclePreview('2027-02-10T10:00:00', 25, '23:59', 30);

      // Assert
      expect(penAdjusted).toBe('3 x S/ 10.92 (últ. S/ 10.91)');
      expect(usdEqual).toBe('4 x US$ 25.00');
      expect(noLast).toBe('2 x S/ 15.50');
      expect(febNonLeap).toEqual({ year: 2027, month: 2, day: 28 });
      expect(febLeap).toEqual({ year: 2028, month: 2, day: 29 });
      expect(marReturn).toEqual({ year: 2027, month: 3, day: 30 });
      expect(febCycle.paymentDateDDMMYYYY).toBe('28/02/2027');
      expect(febCycle.firstInstallmentDateDDMMYYYY).toBe('30/03/2027');
      expect(clampCycleDay(30, 30)).toBe(30);
    });
  });

  describe('BadPathTests', () => {
    it('should return "-" for null/undefined short date and "CL" for empty initials', () => {
      // Arrange
      const emptyName = '   ';

      // Act
      const nullDate = formatShortDateDDMM(null);
      const undefDate = formatShortDateDDMM(undefined);
      const passthrough = formatShortDateDDMM('05/11/2026');
      const initials = getInitials(emptyName);
      const nullNorm = normalizeText(null as unknown as string);

      // Assert
      expect(nullDate).toBe('-');
      expect(undefDate).toBe('-');
      expect(passthrough).toBe('05/11/2026');
      expect(initials).toBe('CL');
      expect(nullNorm).toBe('');
    });

    it('should clamp out-of-range or non-finite cutoff/payment days between 1 and 28', () => {
      // Arrange
      const purchase = '2026-11-10T12:00:00';

      // Act
      const clamped = resolveCyclePreview(purchase, 35, 'invalid-time', 0);
      const nanClamped = resolveCyclePreview('not-a-date', Number.NaN, '23:59', 5);

      // Assert
      expect(clamped.cutoffDateDDMM).toBe('28/11');
      expect(clamped.paymentDateDDMMYYYY).toBe('01/12/2026');
      expect(nanClamped.graceDays).toBeGreaterThanOrEqual(0);
    });
  });

  describe('NeutralPathTests', () => {
    it('should extract two-letter uppercase initials, normalize accented text, and respect exact cutoff instant', () => {
      // Arrange
      const fullName = 'José María Quispe';
      const singleName = 'Ana';
      const exactCutoff = '2026-10-25T23:59:00';
      const sameDayPay = '2026-10-26 10:00:00';

      // Act
      const twoInitials = getInitials(fullName);
      const oneInitial = getInitials(singleName);
      const normalized = normalizeText('  Lácteos & Bebidas  ');
      const atCutoff = resolveCyclePreview(exactCutoff, 25, '23:59:00', 5);
      const equalDayPay = resolveCyclePreview(sameDayPay, 26, '20:00', 26);
      const nowInput = toLocalDateTimeInputValue();

      // Assert
      expect(twoInitials).toBe('JM');
      expect(oneInitial).toBe('A');
      expect(normalized).toBe('lacteos & bebidas');
      expect(atCutoff.isAfterCutoff).toBeFalse();
      expect(equalDayPay.paymentDateDDMMYYYY).toBe('26/11/2026');
      expect(equalDayPay.graceDays).toBe(31);
      expect(nowInput).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    });
  });
});
