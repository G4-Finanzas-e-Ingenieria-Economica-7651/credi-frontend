import { CurrencyCode, RatePeriod, RateType } from '../models/domain.models';
import { decimalPercent, effectiveRate } from '../utils/financial-decimal';
import { formatRatePercent } from '../utils/format.util';
import {
  calculateCashFlowTcea,
  calculateSinglePaymentPreview,
  simulateOfflineFinancialPlan,
  toEffectiveRateForDays,
} from './offline-financial.util';
import vectors from './financial-math-vectors.json';

describe('Offline finance with independent Decimal vectors', () => {
  const seed = 20261203;
  const inputs = [...vectors.cases];
  let state = seed;
  for (let i = inputs.length - 1; i > 0; i--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = (state >>> 0) % (i + 1);
    [inputs[i], inputs[j]] = [inputs[j], inputs[i]];
  }

  it('covers the conversion matrix and the 300 scheduled plans', () => {
    expect(vectors.seed).toBe(seed);
    expect(vectors.rates.length * vectors.horizons.length).toBe(22176);
    expect(inputs.length).toBe(300);
    expect(new Set(inputs.map((item) => item.n)).size).toBe(12);
    expect(formatRatePercent(0.0304390875, 7)).toBe('3.0439088 %');
  });

  for (let start = 0; start < vectors.rates.length; start += 84) {
    it('matches Decimal conversions in batch ' + (start / 84 + 1), () => {
      for (const vector of vectors.rates.slice(start, start + 84)) {
        const [kind, period, cap, fraction] = vector[2] as [RateType, RatePeriod, number, string];
        const unrounded = vector[3] as string[];
        const expected = vector[4] as string[];
        for (const [i, days] of vectors.horizons.entries()) {
          const context = 'seed=' + seed + ' ' + JSON.stringify(vector.slice(0, 3)) + ' days=' + days;
          const raw = toEffectiveRateForDays(Number(fraction), kind, period, cap, days);
          expect(Math.abs(raw - Number(unrounded[i]))).withContext(context).toBeLessThanOrEqual(1e-9);
          expect(decimalPercent(effectiveRate(fraction, kind, period, cap, days)))
            .withContext(context).toBe(expected[i]);
        }
      }
    });
  }

  for (let start = 0; start < inputs.length; start += 20) {
    it('matches Decimal schedule, dates and cash flows in batch ' + (start / 20 + 1), () => {
      for (const sample of inputs.slice(start, start + 20)) {
        const [kind, period, cap, fraction] = sample.comp as [RateType, RatePeriod, number, string];
        const input = {
          amount: Number(sample.amount), installments: sample.n,
          currency: sample.currency as CurrencyCode, purchaseDateTime: sample.purchase,
          cutoffDay: sample.cutoffDay, cutoffTime: sample.cutoffTime, paymentDay: sample.paymentDay,
          rateType: kind, ratePeriod: period, capDays: cap, rateDecimal: Number(fraction),
          applyGracePeriod: sample.grace,
        };
        const { expected } = sample;
        const context = 'seed=' + seed + ' case=' + sample.id + ' ' + JSON.stringify(input);
        const result = simulateOfflineFinancialPlan(input);
        expect(result.cutOffDateTime).withContext(context).toBe(expected.cutoff);
        expect(result.firstPaymentDate).withContext(context).toBe(expected.firstPaymentDate);
        expect(result.graceDays).withContext(context).toBe(expected.graceDays);
        expect(result.displayRates).withContext(context).toEqual({
          tea: expected.tea, tem: expected.tem, tcea: expected.tcea,
        });
        expect(result.tcea).withContext(context).toBe(Number(expected.tceaStored));
        expect(calculateCashFlowTcea(input.amount, sample.purchase.slice(0, 10), result.schedule))
          .withContext(context).toBe(Number(expected.tceaStored));
        expect(result.capitalizedPrincipal).withContext(context).toBe(Number(expected.capitalizedPrincipal));
        expect(result.constantInstallment).withContext(context).toBe(Number(expected.constantInstallment));
        expect(result.totalInterest).withContext(context).toBe(Number(expected.totalInterest));
        expect(result.totalPayable).withContext(context).toBe(Number(expected.totalPayable));
        expect(result.schedule.map((row) => [
          row.dueDate, row.isGrace, row.interest, row.amortization, row.payment, row.balance,
        ])).withContext(context).toEqual(
          expected.rows.map((row) => [row[0], row[1], ...row.slice(2).map(Number)]),
        );
        const rows = result.schedule.filter((row) => !row.isGrace);
        expect(rows.length).withContext(context).toBe(sample.n);
        expect(rows.at(-1)?.balance).withContext(context).toBe(0);
        const single = calculateSinglePaymentPreview(input);
        expect(single).withContext(context).toEqual({
          paymentDateIso: sample.single.paymentDate,
          elapsedDays: sample.single.elapsedDays,
          principal: input.amount,
          interest: Number(sample.single.interest),
          totalWithInterest: Number(sample.single.total),
        });
      }
    });
  }
});
