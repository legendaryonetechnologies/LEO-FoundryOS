import { describe, expect, it } from 'vitest';
import {
  calcAvailableMaterialKg,
  calcBatchYieldPercent,
  calcDashboardMetrics,
  calcDispatchFinancials,
  calcRejectionPareto,
  getBatchQualitySummary,
} from '../calculations';
import { createSeedData } from '../../data/seed';
import { nextRefCode } from '../format';

describe('LEO FoundryOS core calculations', () => {
  it('reconciles available material weight correctly', () => {
    const avail = calcAvailableMaterialKg({
      receivedWeightKg: 8000,
      issuedQtyKg: 5400,
      returnedQtyKg: 350,
      scrapWeightKg: 120,
    });
    expect(avail).toBe(2830);
  });

  it('never returns negative available material weight', () => {
    const avail = calcAvailableMaterialKg({
      receivedWeightKg: 100,
      issuedQtyKg: 200,
      returnedQtyKg: 0,
      scrapWeightKg: 0,
    });
    expect(avail).toBe(0);
  });

  it('calculates retrospective casting yield % from logged input and output weights', () => {
    const yld = calcBatchYieldPercent({
      recordedMaterialInputKg: 1340,
      outputWeightKg: 1015,
    });
    expect(yld).toBe(75.7);
    expect(calcBatchYieldPercent({ recordedMaterialInputKg: 0, outputWeightKg: 100 })).toBe(0);
  });

  it('computes dispatch subtotal, discount, GST, payable, paid, outstanding, and margin', () => {
    const seed = createSeedData();
    const dsp = seed.dispatches[0]; // 60 * 1850 = 111000, discount 2000 -> 109000, GST 18% = 19620, payable 128620, paid 75000
    const fin = calcDispatchFinancials(dsp);
    expect(fin.subtotalInr).toBe(111000);
    expect(fin.discountInr).toBe(2000);
    expect(fin.taxableAmountInr).toBe(109000);
    expect(fin.taxAmountInr).toBe(19620);
    expect(fin.payableInr).toBe(128620);
    expect(fin.paidInr).toBe(75000);
    expect(fin.outstandingInr).toBe(53620);
    expect(fin.totalCostInr).toBe(60 * 1320); // 79200
    expect(fin.marginInr).toBe(109000 - 79200); // 29800
  });

  it('enforces accepted-stock availability by subtracting non-void dispatches', () => {
    const seed = createSeedData();
    // bat-1 has 66 accepted pcs in ins-1 and 60 delivered in dsp-1 => 6 available to dispatch
    const summary = getBatchQualitySummary('bat-1', seed.inspections, seed.dispatches);
    expect(summary.acceptedQty).toBe(66);
    expect(summary.dispatchedQty).toBe(60);
    expect(summary.availableToDispatchQty).toBe(6);
  });

  it('computes rejection Pareto sorted descending with cumulative percentage reaching 100%', () => {
    const seed = createSeedData();
    const pareto = calcRejectionPareto(seed.inspections);
    expect(pareto.length).toBeGreaterThan(0);
    expect(pareto[0].rejectedQty).toBeGreaterThanOrEqual(pareto[pareto.length - 1].rejectedQty);
    expect(pareto[pareto.length - 1].cumulativePercent).toBeGreaterThanOrEqual(99.5);
  });

  it('generates sequential human-readable reference IDs', () => {
    expect(nextRefCode('ORD', ['ORD-2026-101', 'ORD-2026-109'])).toBe('ORD-2026-110');
    expect(nextRefCode('BAT', [])).toBe('BAT-2026-001');
  });

  it('computes dashboard KPIs directly from store seed records', () => {
    const seed = createSeedData();
    const m = calcDashboardMetrics({
      batches: seed.batches,
      inspections: seed.inspections,
      orders: seed.orders,
      materials: seed.materials,
      dispatches: seed.dispatches,
      today: '2026-12-24',
    });
    expect(m.activeBatchCount).toBe(10);
    expect(m.acceptedCastings).toBeGreaterThan(0);
    expect(m.rejectedCastings).toBeGreaterThan(0);
    expect(m.ordersDueCount).toBeGreaterThan(0);
    expect(m.availableInventoryKg).toBeGreaterThan(0);
  });
});
