/**
 * Unit test suite verifying parity between offline-financial.util.ts and Java FinancialEngine.
 * Covers Case 1 and Case 2 French amortization with grace capitalization, 0% interest, and single-payment math.
 */
import {
  calculateCashFlowTcea,
  calculateSinglePaymentPreview,
  roundHalfUp,
  simulateOfflineFinancialPlan,
  toEffectiveRateForDays,
} from './offline-financial.util';

describe('offline-financial.util', () => {
  describe('GoodPathTests', () => {
    it('should match Java FinancialEngine Case 1 (120.00 on 2026-10-20, 16 grace days, 41.46/41.46/41.45)', () => {
      // Arrange
      const input = {
        amount: 120.0,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-20T10:00:00',
        cutoffDay: 25,
        cutoffTime: '20:00:00',
        paymentDay: 5,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.185,
        capDays: null,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(input);
      const installmentRows = plan.schedule.filter((row) => !row.isGrace);

      // Assert
      expect(plan.graceDays).toBe(16);
      expect(plan.capitalizedPrincipal).toBe(120.91);
      expect((plan.tem * 100).toFixed(7)).toBe('1.4245748');
      expect(plan.constantInstallment).toBe(41.46);
      expect(installmentRows.map((row) => row.payment)).toEqual([41.46, 41.46, 41.45]);
      expect(installmentRows.map((row) => row.dueDate)).toEqual([
        '2026-12-05',
        '2027-01-05',
        '2027-02-05',
      ]);
      expect(plan.totalPayable).toBe(124.37);
      expect(plan.totalInterest).toBe(4.37);
      expect(installmentRows[2].balance).toBe(0);
    });

    it('should match Java FinancialEngine Case 2 (15/09/2026 -> 11 grace days, 26/10, 26/11, 26/12)', () => {
      // Arrange
      const input = {
        amount: 120.0,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-09-15T10:00:00',
        cutoffDay: 20,
        cutoffTime: '20:00:00',
        paymentDay: 26,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.185,
        capDays: null,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(input);
      const installmentRows = plan.schedule.filter((row) => !row.isGrace);

      // Assert
      expect(plan.graceDays).toBe(11);
      expect(installmentRows.map((row) => row.dueDate)).toEqual([
        '2026-10-26',
        '2026-11-26',
        '2026-12-26',
      ]);
      expect(installmentRows[2].balance).toBe(0);
    });

    it('should match Java FinancialEngine 0% rate 100.00 / 3 -> 33.33, 33.33, 33.34 closing at 0.00', () => {
      // Arrange
      const input = {
        amount: 100.0,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-01T10:00:00',
        cutoffDay: 20,
        cutoffTime: '20:00:00',
        paymentDay: 26,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0,
        capDays: null,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(input);
      const installmentRows = plan.schedule.filter((row) => !row.isGrace);

      // Assert
      expect(plan.totalInterest).toBe(0);
      expect(plan.totalPayable).toBe(100);
      expect(installmentRows.map((row) => row.payment)).toEqual([33.33, 33.33, 33.34]);
      expect(installmentRows[2].balance).toBe(0);
    });

    it('should match Java FinancialEngine single-payment interest (38.50/24d = 0.44 and 250.00/14d = 1.66)', () => {
      // Arrange
      const principalRec8840 = 38.5;
      const principalRec9010 = 250.0;

      // Act
      const eff24 = toEffectiveRateForDays(0.185, 'EFECTIVA', 'ANUAL', null, 24);
      const eff14 = toEffectiveRateForDays(0.185, 'EFECTIVA', 'ANUAL', null, 14);
      const interestRec8840 = roundHalfUp(principalRec8840 * eff24, 2);
      const interestRec9010 = roundHalfUp(principalRec9010 * eff14, 2);

      // Assert
      expect(interestRec8840).toBe(0.44);
      expect(interestRec9010).toBe(1.66);
    });

    it('should convert NOMINAL rates with explicit and default daily capitalization', () => {
      // Arrange
      const tna = 0.18;

      // Act
      const monthlyCap30 = toEffectiveRateForDays(tna, 'NOMINAL', 'ANUAL', 30, 30);
      const dailyCapDefault = toEffectiveRateForDays(tna, 'NOMINAL', 'ANUAL', null, 30);

      // Assert
      expect(monthlyCap30).toBeCloseTo(0.015, 7);
      expect(dailyCapDefault).toBeGreaterThan(monthlyCap30);
    });

    it('should compute zero-grace schedule when applyGracePeriod=false (120.00, 3 cuotas, TEA 18.50% -> 41.15, 41.15, 41.14, total 123.44)', () => {
      // Arrange
      const input = {
        amount: 120.0,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-20T10:00:00',
        cutoffDay: 25,
        cutoffTime: '20:00:00',
        paymentDay: 5,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.185,
        capDays: null,
        applyGracePeriod: false,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(input);
      const graceRows = plan.schedule.filter((row) => row.isGrace || row.period === 0);

      // Assert
      expect(plan.graceDays).toBe(0);
      expect(plan.capitalizedPrincipal).toBe(120);
      expect(graceRows.length).toBe(0);
      expect(plan.schedule.length).toBe(3);
      expect(plan.schedule.map((row) => row.period)).toEqual([1, 2, 3]);
      expect(plan.schedule.map((row) => row.payment)).toEqual([41.15, 41.15, 41.14]);
      expect(plan.schedule.map((row) => row.dueDate)).toEqual([
        '2026-11-20',
        '2026-12-20',
        '2027-01-20',
      ]);
      expect(plan.firstPaymentDate).toBe('2026-11-20');
      expect(plan.totalPayable).toBe(123.44);
      expect(plan.totalInterest).toBe(3.44);
      expect(plan.schedule[2].balance).toBe(0);
      expect(plan.formulaSummary).toContain('(sin gracia)');
    });

    it('rounds the 501.00 three-installment plan on both sides of a half cent', () => {
      // Arrange
      const base = {
        amount: 501.0,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-20T10:00:00',
        cutoffDay: 25,
        cutoffTime: '20:00:00',
        paymentDay: 5,
        rateType: 'EFECTIVA' as const,
        capDays: null,
        applyGracePeriod: false,
      };

      // Act
      const monthly = simulateOfflineFinancialPlan({
        ...base,
        ratePeriod: 'MENSUAL' as const,
        rateDecimal: 0.005,
      });
      const annual = simulateOfflineFinancialPlan({
        ...base,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.0616778119,
      });
      const below = simulateOfflineFinancialPlan({
        ...base,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.0616778118,
      });
      const binaryQuote = simulateOfflineFinancialPlan({
        ...base,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.06167781186449828,
      });

      // Assert
      for (const plan of [monthly, annual]) {
        expect(plan.schedule[0].interest).toBe(2.51);
        expect(plan.schedule[2].payment).toBe(168.68);
        expect(plan.totalPayable).toBe(506.02);
      }
      for (const plan of [below, binaryQuote]) {
        expect(plan.schedule[0].interest).toBe(2.50);
        expect(plan.schedule[2].payment).toBe(168.67);
        expect(plan.totalPayable).toBe(506.01);
      }
    });

    it('should compute TCEA from dated cash flows (180.00, 3 x 63.49) as 0.2676919', () => {
      // Arrange
      const schedule = ['2027-01-05', '2027-02-05', '2027-03-05'].map((dueDate, i) => ({
        period: i + 1,
        dueDate,
        isGrace: false,
        interest: 0,
        amortization: 0,
        payment: 63.49,
        balance: 0,
      }));

      // Act
      const tcea = calculateCashFlowTcea(180, '2026-11-10', schedule);

      // Assert
      expect(tcea.toFixed(7)).toBe('0.2676919');
    });

    it('should return 0 TCEA when there is no financing cost', () => {
      expect(calculateCashFlowTcea(0, '2026-11-10', [])).toBe(0);
    });
  });

  describe('BadPathTests', () => {
    it('should safely return 0 for non-finite numbers and non-positive days or rates', () => {
      // Arrange
      const invalidRate = Number.NaN;

      // Act
      const nanRounded = roundHalfUp(Number.NaN, 2);
      const infRounded = roundHalfUp(Number.POSITIVE_INFINITY, 2);
      const zeroDaysEff = toEffectiveRateForDays(0.185, 'EFECTIVA', 'ANUAL', null, 0);
      const negDaysEff = toEffectiveRateForDays(0.185, 'EFECTIVA', 'ANUAL', null, -5);
      const nanRateEff = toEffectiveRateForDays(invalidRate, 'EFECTIVA', 'ANUAL', null, 30);

      // Assert
      expect(nanRounded).toBe(0);
      expect(infRounded).toBe(0);
      expect(zeroDaysEff).toBe(0);
      expect(negDaysEff).toBe(0);
      expect(nanRateEff).toBe(0);
    });

    it('should clamp invalid cycle days, malformed timestamps, and negative principal safely', () => {
      // Arrange
      const malformedInput = {
        amount: -25,
        installments: 1,
        currency: 'USD' as const,
        purchaseDateTime: 'not-a-date',
        cutoffDay: 99,
        cutoffTime: 'bad-time',
        paymentDay: 0,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.15,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(malformedInput);

      // Assert
      expect(plan.capitalizedPrincipal).toBe(0);
      expect(plan.schedule.length).toBe(2);
      expect(plan.schedule[1].balance).toBe(0);
      expect(plan.currency).toBe('USD');
    });
  });

  describe('NeutralPathTests', () => {
    it('should rollover after-cutoff purchases and diaPago === diaCorte to next month with 31 grace days', () => {
      // Arrange
      const sameDayInput = {
        amount: 120.0,
        installments: 2,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-26T10:00:00',
        cutoffDay: 26,
        cutoffTime: '20:00:00',
        paymentDay: 26,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.185,
      };
      const afterCutoffInput = {
        ...sameDayInput,
        purchaseDateTime: '2026-10-26T21:30:00',
      };

      // Act
      const sameDayPlan = simulateOfflineFinancialPlan(sameDayInput);
      const afterCutoffPlan = simulateOfflineFinancialPlan(afterCutoffInput);

      // Assert
      expect(sameDayPlan.graceDays).toBe(31);
      expect(sameDayPlan.capitalizedPrincipal).toBe(121.77);
      expect(afterCutoffPlan.cutOffDateTime).toBe('2026-11-26T20:00:00');
      expect(afterCutoffPlan.firstPaymentDate).toBe('2027-01-26');
    });

    it('should close tiny principals cleanly at 0.00 and preserve negative sign in roundHalfUp', () => {
      // Arrange
      const tinyPlanInput = {
        amount: 0.03,
        installments: 3,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-10-20T10:00:00',
        cutoffDay: 25,
        cutoffTime: '23:59:00',
        paymentDay: 5,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.5,
      };

      // Act
      const tinyPlan = simulateOfflineFinancialPlan(tinyPlanInput);
      const negRounded = roundHalfUp(-1.005, 2);

      // Assert
      expect(tinyPlan.schedule[tinyPlan.schedule.length - 1].balance).toBe(0);
      expect(negRounded).toBe(-1.01);
    });

    it('should clamp month-end due dates when applyGracePeriod=false on Jan 31', () => {
      // Arrange
      const jan31Input = {
        amount: 120.0,
        installments: 2,
        currency: 'PEN' as const,
        purchaseDateTime: '2026-01-31T12:00:00',
        cutoffDay: 25,
        cutoffTime: '20:00:00',
        paymentDay: 5,
        rateType: 'EFECTIVA' as const,
        ratePeriod: 'ANUAL' as const,
        rateDecimal: 0.185,
        applyGracePeriod: false,
      };

      // Act
      const plan = simulateOfflineFinancialPlan(jan31Input);

      // Assert
      expect(plan.schedule.map((row) => row.dueDate)).toEqual(['2026-02-28', '2026-03-31']);
      expect(plan.schedule[1].balance).toBe(0);
    });

    it('should compute C-01 single-payment interest (98.00 at 36d, TEA 18.50% -> 1.68, total 99.68) and support paymentDay=30 with Feb clamping (B-07)', () => {
      // Arrange
      const single = calculateSinglePaymentPreview({
        amount: 98.0,
        purchaseDateTime: '2026-11-30T10:00:00',
        cutoffDay: 25,
        cutoffTime: '23:59:00',
        paymentDay: 5,
        rateType: 'EFECTIVA',
        ratePeriod: 'ANUAL',
        rateDecimal: 0.185,
      });

      const day30Plan = simulateOfflineFinancialPlan({
        amount: 120.0,
        installments: 3,
        currency: 'PEN',
        purchaseDateTime: '2026-12-10T10:00:00',
        cutoffDay: 25,
        cutoffTime: '23:59:00',
        paymentDay: 30,
        rateType: 'EFECTIVA',
        ratePeriod: 'ANUAL',
        rateDecimal: 0.185,
        applyGracePeriod: true,
      });

      // Act
      const dueDates = day30Plan.schedule.map((row) => row.dueDate);

      // Assert
      expect(single.elapsedDays).toBe(36);
      expect(single.paymentDateIso).toBe('2027-01-05');
      expect(single.interest).toBe(1.68);
      expect(single.totalWithInterest).toBe(99.68);
      expect(dueDates).toEqual(['2026-12-30', '2027-01-30', '2027-02-28', '2027-03-30']);
    });
  });
});
