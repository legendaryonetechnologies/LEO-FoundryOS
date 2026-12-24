import {
  BatchProduction,
  DispatchRecord,
  FoundryOrder,
  InspectionRecord,
  MaterialLot,
  MaterialStatus,
} from '../types/foundry';
import { roundCurrency } from './format';

/**
 * Available stock weight (kg) on a material lot.
 * Formula: received - issued + returned - scrap
 */
export function calcAvailableMaterialKg(lot: Pick<MaterialLot, 'receivedWeightKg' | 'issuedQtyKg' | 'returnedQtyKg' | 'scrapWeightKg'>): number {
  return Math.max(
    0,
    roundCurrency(lot.receivedWeightKg - lot.issuedQtyKg + lot.returnedQtyKg - lot.scrapWeightKg)
  );
}

export function deriveMaterialStatus(lot: MaterialLot): MaterialStatus {
  if (lot.status === 'Quarantined') return 'Quarantined';
  const avail = calcAvailableMaterialKg(lot);
  if (avail <= 0) return 'Exhausted';
  if (avail <= lot.reorderLevelKg) return 'Low Stock';
  if (lot.issuedQtyKg > 0 && avail < lot.receivedWeightKg) return 'Partially Issued';
  return 'Available';
}

/**
 * Retrospective casting yield percentage computed from recorded input & output weights.
 * No process prescriptions; purely derived from logged records.
 */
export function calcBatchYieldPercent(batch: Pick<BatchProduction, 'recordedMaterialInputKg' | 'outputWeightKg'>): number {
  if (batch.recordedMaterialInputKg <= 0) return 0;
  const pct = (batch.outputWeightKg / batch.recordedMaterialInputKg) * 100;
  return Math.round(pct * 10) / 10;
}

/**
 * Compute accepted, rejected, hold, rework, and already dispatched quantities for a batch.
 */
export function getBatchQualitySummary(
  batchId: string,
  inspections: InspectionRecord[],
  dispatches: DispatchRecord[]
) {
  const activeInspections = inspections.filter((i) => !i.archived && i.batchId === batchId);
  const acceptedQty = activeInspections.reduce((acc, i) => acc + i.acceptedQty, 0);
  const rejectedQty = activeInspections.reduce((acc, i) => acc + i.rejectedQty, 0);
  const holdQty = activeInspections.reduce((acc, i) => acc + i.holdQty, 0);
  const reworkQty = activeInspections.reduce((acc, i) => acc + i.reworkQty, 0);
  const inspectedQty = activeInspections.reduce((acc, i) => acc + i.inspectedQty, 0);

  const dispatchedQty = dispatches
    .filter((d) => !d.archived && d.batchId === batchId && d.invoiceStatus !== 'Void')
    .reduce((acc, d) => acc + d.deliveredQty, 0);

  const availableToDispatchQty = Math.max(0, acceptedQty - dispatchedQty);

  return {
    inspectedQty,
    acceptedQty,
    rejectedQty,
    holdQty,
    reworkQty,
    dispatchedQty,
    availableToDispatchQty,
  };
}

export function getOrderDispatchSummary(order: FoundryOrder, dispatches: DispatchRecord[]) {
  const activeDispatches = dispatches.filter(
    (d) => !d.archived && d.orderId === order.id && d.invoiceStatus !== 'Void'
  );
  const deliveredQty = activeDispatches.reduce((acc, d) => acc + d.deliveredQty, 0);
  const balanceQty = Math.max(0, order.quantity - deliveredQty);
  return { deliveredQty, balanceQty, count: activeDispatches.length };
}

export interface DispatchFinancials {
  subtotalInr: number;
  discountInr: number;
  taxableAmountInr: number;
  taxAmountInr: number;
  payableInr: number;
  paidInr: number;
  outstandingInr: number;
  totalCostInr: number;
  marginInr: number;
  marginPercent: number;
}

export function calcDispatchFinancials(dispatch: DispatchRecord): DispatchFinancials {
  const lineSubtotal =
    dispatch.lineItems.length > 0
      ? dispatch.lineItems.reduce((sum, li) => sum + li.lineTotalInr, 0)
      : dispatch.deliveredQty * dispatch.sellingRateInr;
  const subtotalInr = roundCurrency(lineSubtotal);
  const discountInr = roundCurrency(Math.min(Math.max(0, dispatch.discountInr), subtotalInr));
  const taxableAmountInr = roundCurrency(subtotalInr - discountInr);
  const taxAmountInr = roundCurrency((taxableAmountInr * Math.max(0, dispatch.taxPercent)) / 100);
  const payableInr = roundCurrency(taxableAmountInr + taxAmountInr);

  const paidInr = roundCurrency(
    dispatch.payments.reduce((sum, p) => sum + p.amountInr, 0)
  );
  const outstandingInr = roundCurrency(Math.max(0, payableInr - paidInr));

  const totalCostInr = roundCurrency(dispatch.deliveredQty * dispatch.unitCostEstimateInr);
  const marginInr = roundCurrency(taxableAmountInr - totalCostInr);
  const marginPercent =
    taxableAmountInr > 0 ? Math.round((marginInr / taxableAmountInr) * 1000) / 10 : 0;

  return {
    subtotalInr,
    discountInr,
    taxableAmountInr,
    taxAmountInr,
    payableInr,
    paidInr,
    outstandingInr,
    totalCostInr,
    marginInr,
    marginPercent,
  };
}

export interface ParetoRow {
  category: string;
  count: number;
  rejectedQty: number;
  percent: number;
  cumulativePercent: number;
}

export function calcRejectionPareto(inspections: InspectionRecord[]): ParetoRow[] {
  const map = new Map<string, { count: number; rejectedQty: number }>();
  for (const ins of inspections) {
    if (ins.archived || ins.rejectedQty <= 0) continue;
    const cat = ins.defectCategory === 'None' ? 'Other' : ins.defectCategory;
    const prev = map.get(cat) ?? { count: 0, rejectedQty: 0 };
    map.set(cat, { count: prev.count + 1, rejectedQty: prev.rejectedQty + ins.rejectedQty });
  }
  const rows = Array.from(map.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.rejectedQty - a.rejectedQty);

  const total = rows.reduce((s, r) => s + r.rejectedQty, 0);
  let cumulative = 0;
  return rows.map((r) => {
    const percent = total > 0 ? Math.round((r.rejectedQty / total) * 1000) / 10 : 0;
    cumulative = Math.min(100, Math.round((cumulative + percent) * 10) / 10);
    return {
      ...r,
      percent,
      cumulativePercent: cumulative,
    };
  });
}

export function calcDashboardMetrics(params: {
  batches: BatchProduction[];
  inspections: InspectionRecord[];
  orders: FoundryOrder[];
  materials: MaterialLot[];
  dispatches: DispatchRecord[];
  today?: string;
}) {
  const activeBatches = params.batches.filter((b) => !b.archived && b.status !== 'Cancelled');
  const totalInputKg = activeBatches.reduce((s, b) => s + b.recordedMaterialInputKg, 0);
  const totalOutputKg = activeBatches.reduce((s, b) => s + b.outputWeightKg, 0);
  const batchYieldPercent =
    totalInputKg > 0 ? Math.round((totalOutputKg / totalInputKg) * 1000) / 10 : 0;

  const activeInspections = params.inspections.filter((i) => !i.archived);
  const acceptedCastings = activeInspections.reduce((s, i) => s + i.acceptedQty, 0);
  const rejectedCastings = activeInspections.reduce((s, i) => s + i.rejectedQty, 0);
  const holdCastings = activeInspections.reduce((s, i) => s + i.holdQty, 0);
  const reworkCastings = activeInspections.reduce((s, i) => s + i.reworkQty, 0);

  const openOrders = params.orders.filter(
    (o) => !o.archived && !['Dispatched', 'Cancelled'].includes(o.status)
  );
  const today = params.today ?? '2026-12-24';
  const ordersOverdue = openOrders.filter((o) => o.dueDate < today).length;

  const availableInventoryKg = roundCurrency(
    params.materials
      .filter((m) => !m.archived && m.status !== 'Quarantined')
      .reduce((s, m) => s + calcAvailableMaterialKg(m), 0)
  );
  const lowStockCount = params.materials.filter(
    (m) => !m.archived && deriveMaterialStatus(m) === 'Low Stock'
  ).length;

  const totalDowntimeMinutes = activeBatches.reduce((s, b) => s + b.downtimeMinutes, 0);

  const postedDispatches = params.dispatches.filter(
    (d) => !d.archived && d.invoiceStatus === 'Posted'
  );
  const totalRevenueInr = roundCurrency(
    postedDispatches.reduce((s, d) => s + calcDispatchFinancials(d).taxableAmountInr, 0)
  );
  const totalMarginInr = roundCurrency(
    postedDispatches.reduce((s, d) => s + calcDispatchFinancials(d).marginInr, 0)
  );

  return {
    batchYieldPercent,
    totalInputKg,
    totalOutputKg,
    acceptedCastings,
    rejectedCastings,
    holdCastings,
    reworkCastings,
    ordersDueCount: openOrders.length,
    ordersOverdue,
    availableInventoryKg,
    lowStockCount,
    totalDowntimeMinutes,
    totalRevenueInr,
    totalMarginInr,
    activeBatchCount: activeBatches.length,
  };
}
