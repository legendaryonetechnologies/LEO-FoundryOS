import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Warehouse,
  Clock,
  Plus,
  ArrowRight,
  AlertTriangle,
  Activity,
} from 'lucide-react';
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
  calcBatchYieldPercent,
  calcDashboardMetrics,
  calcRejectionPareto,
  deriveMaterialStatus,
} from '../lib/calculations';
import { formatDate, formatINR, formatNumber, formatPercent, formatWeight } from '../lib/format';
import { KpiCard, PageHeader } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { canAccess } from '../lib/permissions';

export const DashboardPage: React.FC = () => {
  const {
    activeRole,
    activeBranchId,
    policies,
    branches,
    orders,
    batches,
    inspections,
    materials,
    dispatches,
    products,
    activityLog,
  } = useFoundryStore();

  const [rangeDays, setRangeDays] = useState<'all' | '7' | '30'>('all');

  const todayRef = '2026-12-24';

  const filterByBranch = <T extends { branchId?: string }>(items: T[]) =>
    activeBranchId === 'all' ? items : items.filter((i) => i.branchId === activeBranchId);

  const filterByDate = <T extends Record<string, any>>(items: T[], field: string) => {
    if (rangeDays === 'all') return items;
    const cutoff = new Date(todayRef);
    cutoff.setDate(cutoff.getDate() - Number(rangeDays));
    const cutoffISO = cutoff.toISOString().slice(0, 10);
    return items.filter((i) => String(i[field] ?? '').slice(0, 10) >= cutoffISO);
  };

  const scopedBatches = useMemo(() => filterByDate(filterByBranch(batches), 'productionDate'), [batches, activeBranchId, rangeDays]);
  const scopedInspections = useMemo(() => filterByDate(filterByBranch(inspections), 'inspectionDate'), [inspections, activeBranchId, rangeDays]);
  const scopedOrders = useMemo(() => filterByBranch(orders), [orders, activeBranchId]);
  const scopedMaterials = useMemo(() => filterByBranch(materials), [materials, activeBranchId]);
  const scopedDispatches = useMemo(() => filterByDate(filterByBranch(dispatches), 'dispatchDate'), [dispatches, activeBranchId, rangeDays]);

  const metrics = useMemo(
    () =>
      calcDashboardMetrics({
        batches: scopedBatches,
        inspections: scopedInspections,
        orders: scopedOrders,
        materials: scopedMaterials,
        dispatches: scopedDispatches,
        today: todayRef,
      }),
    [scopedBatches, scopedInspections, scopedOrders, scopedMaterials, scopedDispatches]
  );

  const yieldChartData = useMemo(() => {
    return scopedBatches
      .filter((b) => !b.archived && b.status !== 'Cancelled' && b.recordedMaterialInputKg > 0)
      .slice()
      .sort((a, b) => a.productionDate.localeCompare(b.productionDate))
      .map((b) => ({
        batch: b.batchId,
        yieldPct: calcBatchYieldPercent(b),
        outputKg: b.outputWeightKg,
        inputKg: b.recordedMaterialInputKg,
      }));
  }, [scopedBatches]);

  const paretoData = useMemo(() => calcRejectionPareto(scopedInspections), [scopedInspections]);

  const orderStageData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of scopedOrders) {
      if (o.archived || o.status === 'Cancelled') continue;
      counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([stage, count]) => ({ stage, count }));
  }, [scopedOrders]);

  const upcomingOrders = useMemo(
    () =>
      scopedOrders
        .filter((o) => !o.archived && !['Dispatched', 'Cancelled'].includes(o.status))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
    [scopedOrders]
  );

  const reminders = useMemo(() => {
    const items: Array<{ label: string; meta: string; to: string; tone: 'rose' | 'amber' }> = [];
    scopedInspections
      .filter((i) => !i.archived && i.disposition === 'Hold')
      .forEach((i) =>
        items.push({
          label: `QA Hold: ${i.refId} (${i.holdQty} pcs)`,
          meta: `${i.defectCategory} · Logged ${formatDate(i.inspectionDate, policies.dateFormat)}`,
          to: '/inspections',
          tone: 'amber',
        })
      );
    scopedMaterials
      .filter((m) => !m.archived && deriveMaterialStatus(m) === 'Low Stock')
      .forEach((m) =>
        items.push({
          label: `Low Stock: ${m.materialCode}`,
          meta: `Lot ${m.supplierLot} · Location ${m.stockLocation}`,
          to: '/inventory',
          tone: 'amber',
        })
      );
    scopedOrders
      .filter((o) => !o.archived && !['Dispatched', 'Cancelled'].includes(o.status) && o.dueDate < todayRef)
      .forEach((o) =>
        items.push({
          label: `Overdue Order: ${o.refId}`,
          meta: `${o.orderNumber} due ${formatDate(o.dueDate, policies.dateFormat)}`,
          to: '/orders',
          tone: 'rose',
        })
      );
    return items.slice(0, 6);
  }, [scopedInspections, scopedMaterials, scopedOrders, policies.dateFormat]);

  const activeBranchName =
    activeBranchId === 'all'
      ? 'All Plants'
      : branches.find((b) => b.id === activeBranchId)?.name ?? 'Plant';

  const getProductLabel = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    return p ? p.partCode : '—';
  };

  return (
    <div>
      <PageHeader
        title="Foundry Operations Dashboard"
        description={`Live batch-ledger summary for ${activeBranchName} · Reference date: ${formatDate(todayRef, policies.dateFormat)} (Demo)`}
        actions={
          <>
            <select
              value={rangeDays}
              onChange={(e) => setRangeDays(e.target.value as 'all' | '7' | '30')}
              className="ledger-input w-auto py-1.5 text-xs"
              aria-label="Filter dashboard date range"
            >
              <option value="all">All Recorded History</option>
              <option value="30">Last 30 Days</option>
              <option value="7">Last 7 Days</option>
            </select>
            {canAccess(activeRole, 'orders', 'create') && (
              <Link to="/orders" className="ledger-btn-secondary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> New Order
              </Link>
            )}
            {canAccess(activeRole, 'batches', 'create') && (
              <Link to="/batches" className="ledger-btn-primary py-1.5 text-xs">
                <Flame className="h-3.5 w-3.5" /> Log Batch
              </Link>
            )}
          </>
        }
      />

      {/* Primary KPI Grid */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Batch Yield"
          value={formatPercent(metrics.batchYieldPercent)}
          sublabel={`${formatWeight(metrics.totalOutputKg)} / ${formatWeight(metrics.totalInputKg)}`}
          icon={<Flame className="h-4 w-4" />}
          accent="copper"
          to="/batches"
        />
        <KpiCard
          label="Accepted Castings"
          value={formatNumber(metrics.acceptedCastings, 0)}
          sublabel={`${formatNumber(metrics.reworkCastings, 0)} rework · ${formatNumber(metrics.holdCastings, 0)} hold`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="emerald"
          to="/inspections"
        />
        <KpiCard
          label="Rejects"
          value={formatNumber(metrics.rejectedCastings, 0)}
          sublabel="Quarantined & scrap pcs"
          icon={<XCircle className="h-4 w-4" />}
          accent="rose"
          to="/inspections"
        />
        <KpiCard
          label="Orders Due"
          value={metrics.ordersDueCount}
          sublabel={metrics.ordersOverdue > 0 ? `${metrics.ordersOverdue} overdue` : 'All open on schedule'}
          icon={<ClipboardList className="h-4 w-4" />}
          accent={metrics.ordersOverdue > 0 ? 'rose' : 'amber'}
          to="/orders"
        />
        <KpiCard
          label="Available Inventory"
          value={formatWeight(metrics.availableInventoryKg)}
          sublabel={metrics.lowStockCount > 0 ? `${metrics.lowStockCount} lot(s) low stock` : 'Healthy stock level'}
          icon={<Warehouse className="h-4 w-4" />}
          accent={metrics.lowStockCount > 0 ? 'amber' : 'stone'}
          to="/inventory"
        />
        <KpiCard
          label="Recorded Downtime"
          value={`${metrics.totalDowntimeMinutes} m`}
          sublabel={`Across ${metrics.activeBatchCount} batches`}
          icon={<Clock className="h-4 w-4" />}
          accent="stone"
          to="/reports"
        />
      </div>

      {/* Charts Row */}
      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Batch Yield Trend */}
        <div className="ledger-card p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                Retrospective Batch Yield (%) & Output Weight
              </h2>
              <p className="text-xs text-foundry-muted dark:text-[#9E9791]">
                Computed strictly from logged output weight ÷ recorded material input
              </p>
            </div>
            <Link to="/batches" className="text-xs font-medium text-copper-600 hover:underline dark:text-copper-400">
              View batches →
            </Link>
          </div>
          {yieldChartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-foundry-muted">
              No batch records in the selected filter scope.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={yieldChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                  <XAxis dataKey="batch" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: policies.theme === 'dark' ? '#221F1D' : '#FFFFFF',
                      borderColor: policies.theme === 'dark' ? '#3B3632' : '#E2DDD5',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar yAxisId="left" dataKey="outputKg" name="Output (kg)" fill="#C86D2D" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="yieldPct" name="Yield (%)" stroke="#1C1917" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Rejection Pareto Snapshot */}
        <div className="ledger-card p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                Rejection Pareto (Top Defects)
              </h2>
              <p className="text-xs text-foundry-muted dark:text-[#9E9791]">
                Rejected qty by recorded defect category
              </p>
            </div>
            <Link to="/inspections" className="text-xs font-medium text-copper-600 hover:underline dark:text-copper-400">
              Open QA →
            </Link>
          </div>
          {paretoData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-xs text-foundry-muted">
              No rejections logged in the selected filter scope.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paretoData.slice(0, 6)} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#78716C' }} angle={-18} textAnchor="end" interval={0} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#78716C' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: policies.theme === 'dark' ? '#221F1D' : '#FFFFFF',
                      borderColor: policies.theme === 'dark' ? '#3B3632' : '#E2DDD5',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar yAxisId="left" dataKey="rejectedQty" name="Rejected Qty" fill="#B91C1C" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="cumulativePercent" name="Cumulative %" stroke="#C86D2D" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Lower Workspace Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Upcoming Order Queue */}
        <div className="ledger-card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-foundry-border px-4 py-3 dark:border-foundry-graphite-border">
            <h2 className="text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
              Upcoming Orders & Dispatch Queue
            </h2>
            <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-medium text-copper-600 hover:underline dark:text-copper-400">
              All orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Ref</th>
                  <th className="ledger-th">Order / PO</th>
                  <th className="ledger-th">Part</th>
                  <th className="ledger-th text-right">Qty</th>
                  <th className="ledger-th">Due</th>
                  <th className="ledger-th">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {upcomingOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-foundry-muted">
                      No open orders due.
                    </td>
                  </tr>
                ) : (
                  upcomingOrders.map((o) => {
                    const overdue = o.dueDate < todayRef;
                    return (
                      <tr key={o.id} className="hover:bg-foundry-elevated/70 dark:hover:bg-foundry-graphite-elevated/50">
                        <td className="ledger-td font-mono text-xs font-medium">{o.refId}</td>
                        <td className="ledger-td text-xs font-medium">{o.orderNumber}</td>
                        <td className="ledger-td font-mono text-xs text-foundry-muted dark:text-[#9E9791]">
                          {getProductLabel(o.productId)}
                        </td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums">{o.quantity}</td>
                        <td className={`ledger-td font-mono text-xs ${overdue ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}`}>
                          {formatDate(o.dueDate, policies.dateFormat)}
                        </td>
                        <td className="ledger-td">
                          <StatusBadge value={o.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {/* Commercial Snapshot Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-foundry-border bg-foundry-elevated px-4 py-2.5 text-xs dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
            <span className="text-foundry-muted dark:text-[#9E9791]">
              Posted Dispatch Revenue (excl. GST): <strong className="font-mono text-foundry-ink dark:text-[#EDEBE8]">{formatINR(metrics.totalRevenueInr)}</strong>
            </span>
            <span className="text-foundry-muted dark:text-[#9E9791]">
              Est. Gross Margin: <strong className="font-mono text-emerald-700 dark:text-emerald-400">{formatINR(metrics.totalMarginInr)}</strong>
            </span>
          </div>
        </div>

        {/* Actionable Reminders & Stage Mix */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="ledger-card p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Actionable Reminders
              </h2>
              <span className="font-mono text-xs text-foundry-muted">{reminders.length} open</span>
            </div>
            {reminders.length === 0 ? (
              <p className="py-4 text-center text-xs text-foundry-muted">No pending alerts right now.</p>
            ) : (
              <ul className="space-y-2">
                {reminders.map((r, idx) => (
                  <li key={idx}>
                    <Link
                      to={r.to}
                      className="flex items-center justify-between gap-2 rounded-md border border-foundry-border px-3 py-2 transition hover:border-copper-400 hover:bg-foundry-elevated dark:border-foundry-graphite-border dark:hover:bg-foundry-graphite-elevated"
                    >
                      <div className="min-w-0">
                        <div className={`truncate text-xs font-semibold ${r.tone === 'rose' ? 'text-rose-700 dark:text-rose-400' : 'text-foundry-ink dark:text-[#EDEBE8]'}`}>
                          {r.label}
                        </div>
                        <div className="truncate text-[11px] text-foundry-muted dark:text-[#9E9791]">
                          {r.meta}
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-foundry-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="ledger-card p-4">
            <h2 className="mb-2 text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
              Order Stage Distribution
            </h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={orderStageData} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: '#78716C' }} />
                  <YAxis type="category" dataKey="stage" width={118} tick={{ fontSize: 10, fill: '#78716C' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: policies.theme === 'dark' ? '#221F1D' : '#FFFFFF',
                      borderColor: policies.theme === 'dark' ? '#3B3632' : '#E2DDD5',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Orders" fill="#C86D2D" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="ledger-card mt-4 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
            <Activity className="h-4 w-4 text-copper-600" />
            Recent Ledger Activity
          </h2>
          <Link to="/settings" className="text-xs font-medium text-copper-600 hover:underline dark:text-copper-400">
            Full audit log →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
          {activityLog.slice(0, 6).map((act) => (
            <div
              key={act.id}
              className="rounded-md border border-foundry-border bg-foundry-elevated p-2.5 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">{act.action}</span>
                <span className="font-mono text-[10px] text-copper-700 dark:text-copper-400">{act.entityRef}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-foundry-muted dark:text-[#9E9791]">{act.details}</p>
              <div className="mt-1.5 text-[10px] text-foundry-muted/80 dark:text-[#9E9791]/70">
                {act.actorName} · {formatDate(act.timestamp, policies.dateFormat)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
