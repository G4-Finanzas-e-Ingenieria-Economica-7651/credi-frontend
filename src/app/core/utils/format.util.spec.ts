/**
 * Unit test suite for currency, interest rate, date, product image, and error formatting utilities.
 * Verifies thousands comma formatting in formatCurrency, 7-decimal TEM/TED formatting, and BCRP conversions.
 */
import { HttpErrorResponse } from '@angular/common/http';
import {
  DEFAULT_PRODUCT_IMAGE_URL,
  computePreviewRates,
  extractErrorMessage,
  formatCurrency,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatRatePercent,
  resolveProductImageUrl,
  toDecimalRate,
  toPercentRate,
} from './format.util';

describe('format.util', () => {
  describe('GoodPathTests', () => {
    it('should format PEN and USD amounts with thousands commas and 2 decimal places', () => {
      // Arrange
      const penThousand = 1234.5;
      const penSubThousand = 142.85;
      const usdThousand = 1234.5;
      const usdString = '89.9';

      // Act
      const penThousandResult = formatCurrency(penThousand, 'PEN');
      const penSubThousandResult = formatCurrency(penSubThousand, 'PEN');
      const usdThousandResult = formatCurrency(usdThousand, 'USD');
      const usdStringResult = formatCurrency(usdString, 'USD');

      // Assert
      expect(penThousandResult).toBe('S/ 1,234.50');
      expect(penSubThousandResult).toBe('S/ 142.85');
      expect(usdThousandResult).toBe('US$ 1,234.50');
      expect(usdStringResult).toBe('US$ 89.90');
    });

    it('should format decimal rate as 7-decimal percentage by default', () => {
      // Arrange
      const decimalRate = 0.014245748;

      // Act
      const formatted = formatRatePercent(decimalRate);

      // Assert
      expect(formatted).toBe('1.4245748 %');
    });

    it('should convert between UI percentage and API decimal rate', () => {
      // Arrange
      const uiPercent = 18.5;
      const apiDecimal = 0.185;

      // Act
      const toDec = toDecimalRate(uiPercent);
      const toPct = toPercentRate(apiDecimal);

      // Assert
      expect(toDec).toBe(0.185);
      expect(toPct).toBe(18.5);
    });

    it('should format ISO date and datetime strings into DD/MM/YYYY and DD/MM/YYYY HH:mm', () => {
      // Arrange
      const isoDate = '2026-11-05';
      const isoDateTime = '2026-11-05T14:30:00';

      // Act
      const dateResult = formatDateDDMMYYYY(isoDate);
      const dateTimeResult = formatDateTimeDDMMYYYY(isoDateTime);

      // Assert
      expect(dateResult).toBe('05/11/2026');
      expect(dateTimeResult).toBe('05/11/2026 14:30');
    });

    it('should compute EFECTIVA and NOMINAL preview rates under 360/30 convention', () => {
      // Arrange
      const percentValue = 18.5;

      // Act
      const efectiva = computePreviewRates('EFECTIVA', 'ANUAL', percentValue);
      const nominal = computePreviewRates('NOMINAL', 'ANUAL', percentValue, 30);
      const nominalDailyDefault = computePreviewRates('NOMINAL', 'ANUAL', percentValue, null);

      // Assert
      expect(efectiva.tea).toBeCloseTo(0.185, 6);
      expect(efectiva.tem).toBeCloseTo(0.014245748, 7);
      expect(efectiva.ted).toBeGreaterThan(0);
      expect(nominal.tea).toBeGreaterThan(0.185);
      expect(nominalDailyDefault.tea).toBeGreaterThan(nominal.tea);
    });

    it('should extract fieldErrors, object message, or plain string body from HttpErrorResponse', () => {
      // Arrange
      const fieldErr = new HttpErrorResponse({
        status: 400,
        error: { fieldErrors: { ruc: 'RUC inválido' }, message: 'Error de validación' },
      });
      const msgErr = new HttpErrorResponse({
        status: 422,
        error: { message: 'Tasa excede el límite' },
      });
      const strErr = new HttpErrorResponse({
        status: 409,
        error: 'Código de producto duplicado',
      });

      // Act
      const first = extractErrorMessage(fieldErr, 'Fallback');
      const second = extractErrorMessage(msgErr, 'Fallback');
      const third = extractErrorMessage(strErr, 'Fallback');

      // Assert
      expect(first).toBe('RUC inválido');
      expect(second).toBe('Tasa excede el límite');
      expect(third).toBe('Código de producto duplicado');
    });
  });

  describe('BadPathTests', () => {
    it('should fallback to 0.00 when currency amount is null, undefined, NaN, or negative zero', () => {
      // Arrange
      const invalidAmount = 'not-a-number';
      const tinyNegative = -0.001;

      // Act
      const nullResult = formatCurrency(null);
      const undefResult = formatCurrency(undefined, 'USD');
      const nanResult = formatCurrency(invalidAmount);
      const tinyNegResult = formatCurrency(tinyNegative);

      // Assert
      expect(nullResult).toBe('S/ 0.00');
      expect(undefResult).toBe('US$ 0.00');
      expect(nanResult).toBe('S/ 0.00');
      expect(tinyNegResult).toBe('S/ 0.00');
    });

    it('should return 0 % and 0 for non-finite or nullish rates', () => {
      // Arrange
      const nanRate = Number.NaN;

      // Act
      const pctFormatted = formatRatePercent(null);
      const decRate = toDecimalRate(nanRate);
      const pctRate = toPercentRate(undefined);
      const preview = computePreviewRates('EFECTIVA', 'MENSUAL', -5);

      // Assert
      expect(pctFormatted).toBe('0.0000000 %');
      expect(decRate).toBe(0);
      expect(pctRate).toBe(0);
      expect(preview).toEqual({
        ted: 0, tem: 0, tea: 0,
        displayRates: { ted: '0.0000000', tem: '0.0000000', tea: '0.0000000' },
      });
    });

    it('should return connection message on status 0 and fallback on unknown or empty errors', () => {
      // Arrange
      const networkErr = new HttpErrorResponse({ status: 0 });
      const emptyServerErr = new HttpErrorResponse({ status: 500, error: {} });
      const unknownErr = new Error('boom');

      // Act
      const networkMsg = extractErrorMessage(networkErr, 'Fallback');
      const emptyServerMsg = extractErrorMessage(emptyServerErr, 'Error de servidor');
      const fallbackMsg = extractErrorMessage(unknownErr, 'Error inesperado');

      // Assert
      expect(networkMsg).toContain('No se pudo conectar');
      expect(emptyServerMsg).toBe('Error de servidor');
      expect(fallbackMsg).toBe('Error inesperado');
    });
  });

  describe('NeutralPathTests', () => {
    it('should round a seventh-decimal tie HALF_UP after percentage scaling', () => {
      // Arrange
      const dailyNominal36Tem = 0.0304390875;
      const dailyNominal24Tem = 0.020194542;
      const dailyNominal36Tea = 0.43307161;
      const belowTie = 0.0304390874999999;

      // Act
      const tem36 = formatRatePercent(dailyNominal36Tem, 7);
      const tem24 = formatRatePercent(dailyNominal24Tem, 7);
      const tea36 = formatRatePercent(dailyNominal36Tea, 7);
      const negativeTie = formatRatePercent(-dailyNominal36Tem, 7);
      const roundedBelowTie = formatRatePercent(belowTie, 7);

      // Assert
      expect(tem36).toBe('3.0439088 %');
      expect(tem24).toBe('2.0194542 %');
      expect(tea36).toBe('43.3071610 %');
      expect(negativeTie).toBe('-3.0439088 %');
      expect(roundedBelowTie).toBe('3.0439087 %');
    });

    it('should return "-" for empty dates and preserve unparseable date strings', () => {
      // Arrange
      const rawDate = '05/11/2026';

      // Act
      const emptyDate = formatDateDDMMYYYY(null);
      const emptyDateTime = formatDateTimeDDMMYYYY(undefined);
      const dateOnlyTime = formatDateTimeDDMMYYYY('2026-11-05');
      const passthrough = formatDateDDMMYYYY(rawDate);

      // Assert
      expect(emptyDate).toBe('-');
      expect(emptyDateTime).toBe('-');
      expect(dateOnlyTime).toBe('05/11/2026');
      expect(passthrough).toBe(rawDate);
    });

    it('should resolve explicit JPG/API imageUrl and fallback legacy SVGs or empty paths to default-product.jpg', () => {
      // Arrange
      const customUrl = '/assets/products/azucar-rubia.jpg';
      const legacySvg = '/assets/products/aba-001.svg';

      // Act
      const explicit = resolveProductImageUrl(customUrl, 'ABA-001');
      const fromLegacySvg = resolveProductImageUrl(legacySvg, 'aba-001');
      const fromEmpty = resolveProductImageUrl('   ', 'ABA-014');
      const fromNull = resolveProductImageUrl(null, 'UNKNOWN-99');

      // Assert
      expect(explicit).toBe(customUrl);
      expect(fromLegacySvg).toBe(DEFAULT_PRODUCT_IMAGE_URL);
      expect(fromEmpty).toBe('/assets/products/default-product.jpg');
      expect(fromNull).toBe('/assets/products/default-product.jpg');
    });

    it('should format zero and million-scale amounts cleanly with default PEN currency and custom decimals', () => {
      // Arrange
      const zeroAmount = 0;
      const millionAmount = 1000000.5;
      const tea = 0.185;

      // Act
      const zeroFormatted = formatCurrency(zeroAmount);
      const millionFormatted = formatCurrency(millionAmount);
      const teaFormatted = formatRatePercent(tea, 2);

      // Assert
      expect(zeroFormatted).toBe('S/ 0.00');
      expect(millionFormatted).toBe('S/ 1,000,000.50');
      expect(teaFormatted).toBe('18.50 %');
    });
  });
});
