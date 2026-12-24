import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ComposedChart,
  Line,
} from 'recharts';
import { useFoundryStore } from '../store/useFoundryStore';
import {
  calcAvailableMaterialKg,
  calcBatchYieldPercent,
  calcDispatchFinancials,
  calcRejectionPareto,
  deriveMaterialStatus,
} from '../lib/calculations';
import { exportToCSV, exportToExcel } from '../lib/exportUtils';
import { formatDate, formatINR, formatPercent, formatWeight } from '../lib/format';
import { PageHeader } from '../components/ui/SharedUI';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useToast } from '../components/ui/ToastProvider';

type ReportKey = 'yield' | 'quality' | 'orders' | 'inventory' | 'downtime' | 'margin';

const REPORT_TABS: Array<{ key: ReportKey; label: string }> = [
  { key: 'yield', label: 'Batch Yield' },
  { key: 'quality', label: 'Accepted / Rejects & Pareto' },
  { key: 'orders', label: 'Orders Due' },
  { key: 'inventory', label: 'Inventory Reconciliation' },
  { key: 'downtime', label: 'Downtime by Shift' },
  { key: 'margin', label: 'Dispatch & Margin (INR)' },
];

export const ReportsPage: React.FC = () => {
  const toast = useToast();
  const {
    activeBranchId,
    businessProfile,
    policies,
    branches,
    batches,
    inspections,
    orders,
    materials,
    dispatches,
    products,
    customers,
  } = useFoundryStore();

  const [report, setReport] = useState<ReportKey>('yield');
  const [dateFrom, setDateFrom] = useState('2026-11-01');
  const [dateTo, setDateTo] = useState('2027-01-31');

  const branchFilter = <T extends { branchId?: string }>(arr: T[]) =>
    activeBranchId === 'all' ? arr : arr.filter((x) => x.branchId === activeBranchId);

  const inRange = (d: string) => {
    const part = d.slice(0, 10);
    return part >= dateFrom && part <= dateTo;
  };

  const fBatches = useMemo(() => branchFilter(batches).filter((b) => !b.archived && inRange(b.productionDate)), [batches, activeBranchId, dateFrom, dateTo]);
  const fInspections = useMemo(() => branchFilter(inspections).filter((i) => !i.archived && inRange(i.inspectionDate)), [inspections, activeBranchId, dateFrom, dateTo]);
  const fOrders = useMemo(() => branchFilter(orders).filter((o) => !o.archived && inRange(o.dueDate)), [orders, activeBranchId, dateFrom, dateTo]);
  const fMaterials = useMemo(() => branchFilter(materials).filter((m) => !m.archived), [materials, activeBranchId]);
  const fDispatches = useMemo(() => branchFilter(dispatches).filter((d) => !d.archived && d.invoiceStatus !== 'Void' && inRange(d.dispatchDate)), [dispatches, activeBranchId, dateFrom, dateTo]);

  const paretoData = useMemo(() => calcRejectionPareto(fInspections), [fInspections]);

  const downtimeByShift = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of fBatches) {
      map.set(b.shift, (map.get(b.shift) ?? 0) + b.downtimeMinutes);
    }
    return Array.from(map.entries()).map(([shift, minutes]) => ({ shift, minutes }));
  }, [fBatches]);

  const exportRows = useMemo((): Record<string, unknown>[] => {
    switch (report) {
      case 'yield':
        return fBatches.map((b) => ({
          RefID: b.refId,
          BatchID: b.batchId,
          Date: b.productionDate,
          Part: products.find((p) => p.id === b.productId)?.partCode ?? '',
          InputKg: b.recordedMaterialInputKg,
          OutputPcs: b.outputQtyPcs,
          OutputKg: b.outputWeightKg,
          YieldPct: calcBatchYieldPercent(b),
          Status: b.status,
        }));
      case 'quality':
        return paretoData.map((r) => ({
          DefectCategory: r.category,
          Records: r.count,
          RejectedQty: r.rejectedQty,
          SharePct: r.percent,
          CumulativePct: r.cumulativePercent,
        }));
      case 'orders':
        return fOrders.map((o) => ({
          RefID: o.refId,
          OrderNumber: o.orderNumber,
          Customer: customers.find((c) => c.id === o.customerId)?.name ?? '',
          Part: products.find((p) => p.id === o.productId)?.partCode ?? '',
          Quantity: o.quantity,
          DueDate: o.dueDate,
          Priority: o.priority,
          Status: o.status,
        }));
      case 'inventory':
        return fMaterials.map((m) => ({
          RefID: m.refId,
          MaterialCode: m.materialCode,
          SupplierLot: m.supplierLot,
          ReceivedKg: m.receivedWeightKg,
          IssuedKg: m.issuedQtyKg,
          ReturnedKg: m.returnedQtyKg,
          ScrapKg: m.scrapWeightKg,
          AvailableKg: calcAvailableMaterialKg(m),
          Status: deriveMaterialStatus(m),
        }));
      case 'downtime':
        return fBatches.map((b) => ({
          BatchID: b.batchId,
          Date: b.productionDate,
          Shift: b.shift,
          DowntimeMinutes: b.downtimeMinutes,
          Reason: b.downtimeReason,
        }));
      case 'margin':
        return fDispatches.map((d) => {
          const fin = calcDispatchFinancials(d);
          return {
            Invoice: d.invoiceNumber,
            Date: d.dispatchDate,
            Customer: customers.find((c) => c.id === d.customerId)?.name ?? '',
            DeliveredQty: d.deliveredQty,
            TaxableINR: fin.taxableAmountInr,
            TotalCostINR: fin.totalCostInr,
            MarginINR: fin.marginInr,
            MarginPct: fin.marginPercent,
            Status: d.invoiceStatus,
          };
        });
    }
  }, [report, fBatches, paretoData, fOrders, fMaterials, fDispatches, products, customers]);

  const activeBranchName =
    activeBranchId === 'all' ? 'All Plants' : branches.find((b) => b.id === activeBranchId)?.name ?? '';

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Reports & Analytics"
          description="Live reports computed from the exact filtered records shown on screen. Supports CSV, Excel (.xlsx), and Print/PDF."
          actions={
            <>
              <button
                onClick={() => {
                  exportToCSV(`leo-foundryos-${report}-report`, exportRows);
                  toast.info('CSV exported', `${exportRows.length} rows exported.`);
                }}
                disabled={exportRows.length === 0}
                className="ledger-btn-secondary py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                onClick={() => {
                  exportToExcel(`leo-foundryos-${report}-report`, report.toUpperCase(), exportRows);
                  toast.info('Excel exported', `${exportRows.length} rows exported.`);
                }}
                disabled={exportRows.length === 0}
                className="ledger-btn-secondary py-1.5 text-xs"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
              </button>
              <button onClick={() => window.print()} className="ledger-btn-primary py-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" /> Print / PDF
              </button>
            </>
          }
        />

        {/* Report Selector + Date Filters */}
        <div className="ledger-card mb-4 flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setReport(t.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  report === t.key
                    ? 'bg-copper-600 text-white'
                    : 'bg-foundry-canvas text-foundry-ink-secondary hover:bg-foundry-border dark:bg-foundry-charcoal dark:text-stone-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-foundry-muted">Range:</span>
            <input type="date" className="ledger-input w-auto py-1 font-mono text-xs" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            <span className="text-foundry-muted">to</span>
            <input type="date" className="ledger-input w-auto py-1 font-mono text-xs" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="print-sheet ledger-card p-5">
        <div className="mb-4 flex items-center justify-between border-b border-foundry-border pb-3 dark:border-foundry-graphite-border">
          <div className="flex items-center gap-3">
            <BrandLogo logoUrl={businessProfile.logoUrl} size="md" />
            <div>
              <h2 className="text-base font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                {REPORT_TABS.find((t) => t.key === report)?.label} Report
              </h2>
              <p className="text-xs text-foundry-muted">
                {businessProfile.companyName} · {activeBranchName} · {formatDate(dateFrom, policies.dateFormat)} – {formatDate(dateTo, policies.dateFormat)}
              </p>
            </div>
          </div>
          <div className="text-right text-[11px] font-mono text-foundry-muted">
            {exportRows.length} rows · Demo data
          </div>
        </div>

        {/* Chart Area */}
        {report === 'yield' && fBatches.length > 0 && (
          <div className="mb-5 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fBatches.map((b) => ({ batch: b.batchId, yieldPct: calcBatchYieldPercent(b), outputKg: b.outputWeightKg }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                <XAxis dataKey="batch" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#78716C' }} />
                <Tooltip />
                <Bar dataKey="yieldPct" name="Yield %" fill="#C86D2D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {report === 'quality' && paretoData.length > 0 && (
          <div className="mb-5 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paretoData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis yAxisId="right" orientation="right" unit="%" domain={[0, 100]} tick={{ fontSize: 11, fill: '#78716C' }} />
                <Tooltip />
                <Bar yAxisId="left" dataKey="rejectedQty" name="Rejected Qty" fill="#B91C1C" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="cumulativePercent" name="Cumulative %" stroke="#C86D2D" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {report === 'downtime' && downtimeByShift.length > 0 && (
          <div className="mb-5 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={downtimeByShift}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                <XAxis dataKey="shift" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis unit=" m" tick={{ fontSize: 11, fill: '#78716C' }} />
                <Tooltip />
                <Bar dataKey="minutes" name="Downtime (min)" fill="#78716C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Generic synchronized table matching exportRows */}
        <div className="overflow-x-auto">
          {exportRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-foundry-muted">
              No records match the selected plant and date range.
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  {Object.keys(exportRows[0]).map((key) => (
                    <th key={key} className="ledger-th">{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {exportRows.map((row, idx) => (
                  <tr key={idx}>
                    {Object.entries(row).map(([k, v]) => {
                      let formatted = String(v ?? '—');
                      if (k.endsWith('INR') && typeof v === 'number') formatted = formatINR(v);
                      else if (k.endsWith('Kg') && typeof v === 'number') formatted = formatWeight(v);
                      else if (k.endsWith('Pct') && typeof v === 'number') formatted = formatPercent(v);
                      return (
                        <td key={k} className={`ledger-td text-xs ${typeof v === 'number' ? 'font-mono tabular-nums' : ''}`}>
                          {formatted}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 border-t border-foundry-border pt-2.5 text-center text-[10px] text-foundry-muted dark:border-foundry-graphite-border">
          LEO FoundryOS · Powered by Legendary One · Fictional demo analytics (not real-world compliance certification)
        </div>
      </div>
    </div>
  );
};
