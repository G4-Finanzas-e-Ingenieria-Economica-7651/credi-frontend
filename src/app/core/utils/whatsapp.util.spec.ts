/**
 * Unit test suite for WhatsApp click-to-chat formatting helpers in whatsapp.util.ts.
 * Verifies Peruvian phone normalization, URL encoding, cutoff reminders, statements, and receipts.
 */
import { AccountStatement, CutoffDetail, PaymentReceipt } from '../models/domain.models';
import {
  buildCutoffWhatsAppMessage,
  buildPaymentReceiptWhatsAppMessage,
  buildStatementWhatsAppMessage,
  buildWhatsAppUrl,
  normalizePeruvianPhone,
} from './whatsapp.util';

describe('whatsapp.util', () => {
  describe('GoodPathTests', () => {
    it('should normalize 9-digit Peruvian mobile numbers and build valid wa.me click-to-chat URLs', () => {
      // Arrange
      const localPhone = '987 654 321';
      const internationalPhone = '+51 987 654 321';
      const message = 'Hola María, total a pagar: S/ 142.85';

      // Act
      const normalizedLocal = normalizePeruvianPhone(localPhone);
      const normalizedIntl = normalizePeruvianPhone(internationalPhone);
      const url = buildWhatsAppUrl(localPhone, message);

      // Assert
      expect(normalizedLocal).toBe('51987654321');
      expect(normalizedIntl).toBe('51987654321');
      expect(url.startsWith('https://wa.me/51987654321?text=')).toBeTrue();
      expect(decodeURIComponent(url.split('?text=')[1])).toBe(message);
    });

    it('should format cutoff WhatsApp message with DD/MM/YYYY dates, comma-formatted totals, and Art. 1221 notice', () => {
      // Arrange
      const detail: CutoffDetail = {
        cutoffId: 'cut-1',
        storeName: 'Bodega Don José',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'María Mendoza',
        clientPhone: '987654321',
        currency: 'PEN',
        cutoffDateTime: '2026-10-25T23:59:00',
        paymentDueDate: '2026-11-05',
        compAnnualRateDecimal: 0.185,
        moraAnnualRateDecimal: 0.035,
        items: [],
        lateFeeInterest: 0.07,
        totalPayable: 1234.5,
        status: 'VENCIDO',
      };

      // Act
      const text = buildCutoffWhatsAppMessage(detail);

      // Assert
      expect(text).toContain('María Mendoza');
      expect(text).toContain('Bodega Don José');
      expect(text).toContain('Corte: 25/10/2026');
      expect(text).toContain('Pagar hasta: 05/11/2026');
      expect(text).toContain('S/ 1,234.50');
      expect(text).toContain('mora: S/ 0.07');
      expect(text).toContain('Art. 1221 C.C.');
    });

    it('should format account statement WhatsApp message with Art. 1257 breakdown and available credit', () => {
      // Arrange
      const statement: AccountStatement = {
        client: {
          id: 'cli-1',
          clientCode: 'CLI-001',
          documentType: 'DNI',
          documentNumber: '72819043',
          firstName: 'María',
          lastName: 'Mendoza',
          fullName: 'María Mendoza',
          phone: '+51 987 654 321',
          address: 'Av. Los Fresnos 452',
          username: 'maria.mendoza',
          status: 'ACTIVO',
          healthStatus: 'CON_ATRASO',
          currency: 'PEN',
          creditLimit: 500,
          currentDebt: 424.83,
          availableCredit: 75.17,
          overdueDays: 5,
          cutoffDay: 25,
          paymentDay: 5,
          maxInstallments: 3,
          compAnnualEffectiveRateDecimal: 0.185,
        },
        storeName: 'Bodega Don José',
        queryDate: '2026-11-10',
        overdueDays: 5,
        cutOffDateTime: '2026-10-25T23:59:00',
        paymentDueDate: '2026-11-05',
        statusBadge: 'CON_ATRASO',
        totalDueToday: 142.85,
        statementBaseTotal: 142.78,
        imputationBreakdown: {
          mora: 0.07,
          interesCompensatorio: 4.75,
          capital: 138.03,
          total: 142.85,
        },
        creditLine: 500,
        totalDebt: 424.83,
        availableCredit: 75.17,
        oldestUnpaidCutOffId: 'cut-1',
        activeCondition: {
          currency: 'PEN',
          creditLimit: 500,
          maxInstallments: 3,
          cutoffDay: 25,
          cutoffTime: '23:59:00',
          paymentDay: 5,
          compRateType: 'EFECTIVA',
          compRatePeriod: 'ANUAL',
          compRateDecimal: 0.185,
          compCapDays: null,
          moraRateType: 'EFECTIVA',
          moraRatePeriod: 'ANUAL',
          moraRateDecimal: 0.035,
          moraCapDays: null,
          acceptsLaw27291: true,
        },
        purchases: [],
        payments: [],
      };

      // Act
      const text = buildStatementWhatsAppMessage(statement);

      // Assert
      expect(text).toContain('María Mendoza');
      expect(text).toContain('Total exigible hoy: S/ 142.85');
      expect(text).toContain('Mora: S/ 0.07');
      expect(text).toContain('Interés: S/ 4.75');
      expect(text).toContain('Capital: S/ 138.03');
      expect(text).toContain('Crédito disponible: S/ 75.17');
    });

    it('should format payment receipt WhatsApp message with Art. 1257 allocation and updated available credit', () => {
      // Arrange
      const receipt: PaymentReceipt = {
        paymentId: 'pay-001',
        cutOffId: 'cut-1',
        storeName: 'Bodega Don José',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'María Mendoza',
        documentNumber: '72819043',
        currency: 'PEN',
        paymentDateTime: '2026-11-10T15:45:00',
        paymentMethod: 'YAPE_PLIN',
        operationNumber: 'OP-778219',
        allocation: {
          mora: 0.07,
          interesCompensatorio: 4.75,
          capital: 138.03,
          total: 142.85,
        },
        remainingCutoffBalance: 0,
        availableCreditAfterPayment: 218.02,
      };

      // Act
      const text = buildPaymentReceiptWhatsAppMessage(receipt);

      // Assert
      expect(text).toContain('Comprobante Credi');
      expect(text).toContain('CLI-001');
      expect(text).toContain('10/11/2026 15:45');
      expect(text).toContain('YAPE_PLIN');
      expect(text).toContain('Pago total recibido: S/ 142.85');
      expect(text).toContain('Mora S/ 0.07, Interés S/ 4.75, Capital S/ 138.03');
      expect(text).toContain('Nuevo disponible: S/ 218.02');
    });
  });

  describe('BadPathTests', () => {
    it('should strip non-numeric characters and return empty string for null or alpha phone inputs', () => {
      // Arrange
      const nullPhone = null as unknown as string;
      const alphaPhone = 'abc-xyz';

      // Act
      const fromNull = normalizePeruvianPhone(nullPhone);
      const fromAlpha = normalizePeruvianPhone(alphaPhone);
      const emptyUrl = buildWhatsAppUrl('', '');

      // Assert
      expect(fromNull).toBe('');
      expect(fromAlpha).toBe('');
      expect(emptyUrl).toBe('https://wa.me/?text=');
    });
  });

  describe('NeutralPathTests', () => {
    it('should preserve existing 51 country code or non-mobile numbers and percent-encode newlines', () => {
      // Arrange
      const alreadyPrefixed = '51987654321';
      const landline = '014567890';
      const multilineMessage = 'Línea 1\nUSD: US$ 1,234.50';
      const usdCutoff: CutoffDetail = {
        cutoffId: 'cut-usd',
        storeName: 'Bodega Central',
        clientId: 'cli-usd',
        clientCode: 'CLI-099',
        clientName: 'Carlos Ramos',
        clientPhone: '987654321',
        currency: 'USD',
        cutoffDateTime: '2026-11-25T23:59:00',
        paymentDueDate: '2026-12-05',
        compAnnualRateDecimal: 0.15,
        moraAnnualRateDecimal: 0.03,
        items: [],
        lateFeeInterest: 0,
        totalPayable: 120,
        status: 'GENERADO',
      };

      // Act
      const keptIntl = normalizePeruvianPhone(alreadyPrefixed);
      const keptLandline = normalizePeruvianPhone(landline);
      const encodedUrl = buildWhatsAppUrl(alreadyPrefixed, multilineMessage);
      const usdText = buildCutoffWhatsAppMessage(usdCutoff);

      // Assert
      expect(keptIntl).toBe('51987654321');
      expect(keptLandline).toBe('014567890');
      expect(encodedUrl).toContain('https://wa.me/51987654321?text=');
      expect(encodedUrl).toContain('%0A');
      expect(decodeURIComponent(encodedUrl.split('?text=')[1])).toBe(multilineMessage);
      expect(usdText).toContain('US$ 120.00');
      expect(usdText).toContain('mora: US$ 0.00');
    });

    it('should separate upcoming cutoffs in statement WhatsApp message and include PAG-XXXX folio in receipt message (C-02, B-02)', () => {
      // Arrange
      const statementWithUpcoming: AccountStatement = {
        client: {
          id: 'cli-1',
          clientCode: 'CLI-001',
          documentType: 'DNI',
          documentNumber: '72819043',
          firstName: 'María',
          lastName: 'Mendoza',
          fullName: 'María Mendoza',
          phone: '+51 987 654 321',
          address: null,
          username: 'maria.mendoza',
          status: 'ACTIVO',
          healthStatus: 'AL_DIA',
          currency: 'PEN',
          creditLimit: 500,
          currentDebt: 281.98,
          availableCredit: 218.02,
          overdueDays: 0,
          cutoffDay: 25,
          paymentDay: 5,
          maxInstallments: 6,
          compAnnualEffectiveRateDecimal: 0.185,
        },
        storeName: 'Bodega Don José',
        queryDate: '2026-11-10',
        overdueDays: 0,
        cutOffDateTime: '2026-10-25T23:59:00',
        paymentDueDate: null,
        statusBadge: 'AL_DIA',
        totalDueToday: 0,
        statementBaseTotal: 0,
        imputationBreakdown: { mora: 0, interesCompensatorio: 0, capital: 0, total: 0 },
        creditLine: 500,
        totalDebt: 281.98,
        availableCredit: 218.02,
        oldestUnpaidCutOffId: null,
        activeCondition: {
          currency: 'PEN',
          creditLimit: 500,
          maxInstallments: 6,
          cutoffDay: 25,
          cutoffTime: '23:59:00',
          paymentDay: 5,
          compRateType: 'EFECTIVA',
          compRatePeriod: 'ANUAL',
          compRateDecimal: 0.185,
          compCapDays: null,
          moraRateType: 'EFECTIVA',
          moraRatePeriod: 'ANUAL',
          moraRateDecimal: 0.035,
          moraCapDays: null,
          acceptsLaw27291: true,
        },
        purchases: [],
        payments: [],
        upcomingCutoffsTotal: 281.98,
        nextUpcomingDueDate: '2026-12-05',
      };
      const receiptWithFolio: PaymentReceipt = {
        paymentId: 'pay-uuid',
        receiptCode: 'PAG-0001',
        cutOffId: 'cut-1',
        storeName: 'Bodega Don José',
        clientId: 'cli-1',
        clientCode: 'CLI-001',
        clientName: 'María Mendoza',
        documentNumber: '72819043',
        currency: 'PEN',
        paymentDateTime: '2026-11-10T15:45:00',
        paymentMethod: 'EFECTIVO',
        operationNumber: null,
        allocation: { mora: 0.07, interesCompensatorio: 4.75, capital: 138.03, total: 142.85 },
        remainingCutoffBalance: 0,
        availableCreditAfterPayment: 218.02,
      };

      // Act
      const stmtText = buildStatementWhatsAppMessage(statementWithUpcoming);
      const receiptText = buildPaymentReceiptWhatsAppMessage(receiptWithFolio);

      // Assert
      expect(stmtText).toContain('Total exigible hoy: S/ 0.00');
      expect(stmtText).toContain('Por vencer (Vence 05/12/2026): S/ 281.98');
      expect(receiptText).toContain('Comprobante Credi · PAG-0001');
    });
  });
});
