import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Eye, Pencil } from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { BatchProduction, BatchStatus, ShiftName } from '../types/foundry';
import { calcAvailableMaterialKg, calcBatchYieldPercent, getBatchQualitySummary } from '../lib/calculations';
import { canAccess } from '../lib/permissions';
import { formatDate, formatPercent, formatWeight, todayISO } from '../lib/format';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader, PaginationBar } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Drawer, Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

const SHIFTS: ShiftName[] = [
  'Shift A (06:00-14:00)',
  'Shift B (14:00-22:00)',
  'Shift C (22:00-06:00)',
];

const BATCH_STATUSES: BatchStatus[] = [
  'Planned',
  'In Progress',
  'Logged',
  'Pending Inspection',
  'Released',
  'Hold',
  'Closed',
  'Cancelled',
];

export const BatchesPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    activeBranchId,
    policies,
    batches,
    orders,
    products,
    materials,
    staff,
    inspections,
    dispatches,
    createBatch,
    updateBatch,
    updateBatchStatus,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'batches', 'create');
  const canEdit = canAccess(activeRole, 'batches', 'edit');
  const canExport = canAccess(activeRole, 'batches', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BatchProduction | null>(null);
  const [detail, setDetail] = useState<BatchProduction | null>(null);

  const [form, setForm] = useState({
    batchId: '',
    orderId: '',
    materialLotId: '',
    recordedMaterialInputKg: 1000,
    outputQtyPcs: 0,
    outputWeightKg: 0,
    runnerScrapWeightKg: 0,
    downtimeMinutes: 0,
    downtimeReason: 'None',
    operatorId: '',
    shift: SHIFTS[0],
    productionDate: todayISO(),
    status: 'Logged' as BatchStatus,
    observationNote: '',
    autoIssueMaterial: true,
  });

  const getOrder = (id: string) => orders.find((o) => o.id === id);
  const getProduct = (id: string) => products.find((p) => p.id === id);
  const getMaterial = (id: string) => materials.find((m) => m.id === id);
  const getStaff = (id: string) => staff.find((s) => s.id === id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return batches
      .filter((b) => !b.archived)
      .filter((b) => (activeBranchId === 'all' ? true : b.branchId === activeBranchId))
      .filter((b) => (statusFilter === 'ALL' ? true : b.status === statusFilter))
      .filter(
        (b) =>
          !q ||
          `${b.refId} ${b.batchId} ${getOrder(b.orderId)?.orderNumber ?? ''} ${getProduct(b.productId)?.partCode ?? ''} ${b.shift}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.productionDate.localeCompare(a.productionDate));
  }, [batches, activeBranchId, query, statusFilter, orders, products]);

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    const openOrder = orders.find((o) => !o.archived && !['Dispatched', 'Cancelled'].includes(o.status));
    const availLot = materials.find((m) => !m.archived && m.status !== 'Quarantined' && calcAvailableMaterialKg(m) > 0);
    setEditing(null);
    setForm({
      batchId: `H26-${211 + batches.length}`,
      orderId: openOrder?.id ?? '',
      materialLotId: availLot?.id ?? '',
      recordedMaterialInputKg: 1000,
      outputQtyPcs: 0,
      outputWeightKg: 0,
      runnerScrapWeightKg: 0,
      downtimeMinutes: 0,
      downtimeReason: 'None',
      operatorId: staff[1]?.id ?? staff[0]?.id ?? '',
      shift: SHIFTS[0],
      productionDate: todayISO(),
      status: 'Logged',
      observationNote: '',
      autoIssueMaterial: true,
    });
    setFormOpen(true);
  };

  const openEdit = (b: BatchProduction) => {
    setEditing(b);
    setForm({
      batchId: b.batchId,
      orderId: b.orderId,
      materialLotId: b.materialLotId,
      recordedMaterialInputKg: b.recordedMaterialInputKg,
      outputQtyPcs: b.outputQtyPcs,
      outputWeightKg: b.outputWeightKg,
      runnerScrapWeightKg: b.runnerScrapWeightKg,
      downtimeMinutes: b.downtimeMinutes,
      downtimeReason: b.downtimeReason,
      operatorId: b.operatorId,
      shift: b.shift,
      productionDate: b.productionDate,
      status: b.status,
      observationNote: b.observationNote,
      autoIssueMaterial: false,
    });
    setFormOpen(true);
  };

  const handleSave = () => {
    if (editing) {
      const r = updateBatch(editing.id, {
        recordedMaterialInputKg: Number(form.recordedMaterialInputKg),
        outputQtyPcs: Number(form.outputQtyPcs),
        outputWeightKg: Number(form.outputWeightKg),
        runnerScrapWeightKg: Number(form.runnerScrapWeightKg),
        downtimeMinutes: Number(form.downtimeMinutes),
        downtimeReason: form.downtimeReason,
        operatorId: form.operatorId,
        shift: form.shift,
        productionDate: form.productionDate,
        status: form.status,
        observationNote: form.observationNote,
      });
      if (!r.ok) return toast.error('Update failed', r.error);
      toast.success('Batch updated', `${editing.batchId} yield recomputed.`);
    } else {
      const order = getOrder(form.orderId);
      const r = createBatch({
        batchId: form.batchId.trim(),
        orderId: form.orderId,
        productId: order?.productId ?? '',
        branchId: order?.branchId ?? 'br-cbe',
        materialLotId: form.materialLotId,
        recordedMaterialInputKg: Number(form.recordedMaterialInputKg),
        outputQtyPcs: Number(form.outputQtyPcs),
        outputWeightKg: Number(form.outputWeightKg),
        runnerScrapWeightKg: Number(form.runnerScrapWeightKg),
        downtimeMinutes: Number(form.downtimeMinutes),
        downtimeReason: form.downtimeReason,
        operatorId: form.operatorId,
        shift: form.shift,
        productionDate: form.productionDate,
        status: form.status,
        observationNote: form.observationNote,
        autoIssueMaterial: form.autoIssueMaterial,
      });
      if (!r.ok) return toast.error('Creation blocked', r.error);
      toast.success('Batch logged', `${r.data?.batchId} allocated to ${order?.refId}.`);
    }
    setFormOpen(false);
  };

  const liveYield =
    form.recordedMaterialInputKg > 0
      ? Math.round((form.outputWeightKg / form.recordedMaterialInputKg) * 1000) / 10
      : 0;

  return (
    <div>
      <PageHeader
        title="Batch Production"
        description="Retrospective batch quantity logging and yield computation. No process prescriptions or operating instructions."
        actions={
          <>
            {canExport && (
              <button
                onClick={() => {
                  exportToCSV(
                    'leo-foundryos-batches',
                    filtered.map((b) => ({
                      RefID: b.refId,
                      BatchID: b.batchId,
                      Order: getOrder(b.orderId)?.refId ?? '',
                      Part: getProduct(b.productId)?.partCode ?? '',
                      MaterialLot: getMaterial(b.materialLotId)?.supplierLot ?? '',
                      InputKg: b.recordedMaterialInputKg,
                      OutputPcs: b.outputQtyPcs,
                      OutputKg: b.outputWeightKg,
                      YieldPercent: calcBatchYieldPercent(b),
                      DowntimeMin: b.downtimeMinutes,
                      Shift: b.shift,
                      Status: b.status,
                    }))
                  );
                  toast.info('CSV exported');
                }}
                className="ledger-btn-secondary py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button onClick={openCreate} className="ledger-btn-primary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Log New Batch
              </button>
            )}
          </>
        }
      />

      <div className="ledger-card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foundry-muted" />
          <input
            className="ledger-input py-1.5 pl-8 text-xs"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search batch ID, order, part code, shift…"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="ledger-input w-auto py-1.5 text-xs"
        >
          <option value="ALL">All Statuses</option>
          {BATCH_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
              <tr>
                <th className="ledger-th">Ref ID</th>
                <th className="ledger-th">Batch ID</th>
                <th className="ledger-th">Order / Part</th>
                <th className="ledger-th text-right">Material Input</th>
                <th className="ledger-th text-right">Output (pcs / kg)</th>
                <th className="ledger-th text-right">Yield %</th>
                <th className="ledger-th">Operator / Shift</th>
                <th className="ledger-th">Status</th>
                <th className="ledger-th">Date</th>
                <th className="ledger-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState title="No batch logs" description="Log a casting batch linked to an order and material lot." />
                  </td>
                </tr>
              ) : (
                paged.map((b) => {
                  const yld = calcBatchYieldPercent(b);
                  return (
                    <tr key={b.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                      <td className="ledger-td font-mono text-xs text-copper-700 dark:text-copper-400">{b.refId}</td>
                      <td className="ledger-td font-mono text-xs font-semibold">{b.batchId}</td>
                      <td className="ledger-td">
                        <div className="font-mono text-xs">{getOrder(b.orderId)?.refId ?? '—'}</div>
                        <div className="text-[11px] text-foundry-muted">{getProduct(b.productId)?.partCode}</div>
                      </td>
                      <td className="ledger-td text-right font-mono text-xs tabular-nums">
                        <div>{formatWeight(b.recordedMaterialInputKg)}</div>
                        <div className="text-[10px] text-foundry-muted">{getMaterial(b.materialLotId)?.materialCode}</div>
                      </td>
                      <td className="ledger-td text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold">{b.outputQtyPcs} pcs</div>
                        <div className="text-[10px] text-foundry-muted">{formatWeight(b.outputWeightKg)}</div>
                      </td>
                      <td className="ledger-td text-right font-mono text-xs font-semibold tabular-nums">
                        <span className={yld >= 70 ? 'text-emerald-700 dark:text-emerald-400' : yld > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-foundry-muted'}>
                          {formatPercent(yld)}
                        </span>
                      </td>
                      <td className="ledger-td">
                        <div className="text-xs font-medium">{getStaff(b.operatorId)?.name ?? '—'}</div>
                        <div className="text-[11px] text-foundry-muted">{b.shift.split(' ')[0]} {b.shift.split(' ')[1]}</div>
                      </td>
                      <td className="ledger-td"><StatusBadge value={b.status} /></td>
                      <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                        {formatDate(b.productionDate, policies.dateFormat)}
                      </td>
                      <td className="ledger-td text-right">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => setDetail(b)} className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas" title="View details">
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && (
                            <button onClick={() => openEdit(b)} className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-copper-700" title="Edit">
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
      </div>

      {/* Create/Edit Batch Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Batch ${editing.batchId}` : 'Log Casting Batch'}
        subtitle="Yield % is calculated retrospectively from recorded output weight ÷ material input weight."
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div className="text-xs text-foundry-muted">
              Calculated Yield: <strong className="font-mono text-copper-700 dark:text-copper-400">{formatPercent(liveYield)}</strong>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setFormOpen(false)} className="ledger-btn-secondary">Cancel</button>
              <button onClick={handleSave} className="ledger-btn-primary">{editing ? 'Save Batch' : 'Create Batch'}</button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Batch ID" required>
            <input
              className="ledger-input font-mono"
              disabled={!!editing}
              value={form.batchId}
              onChange={(e) => setForm({ ...form, batchId: e.target.value })}
            />
          </Field>
          <Field label="Production Date" required>
            <input
              type="date"
              className="ledger-input font-mono"
              value={form.productionDate}
              onChange={(e) => setForm({ ...form, productionDate: e.target.value })}
            />
          </Field>
          <Field label="Linked Order" required>
            <select
              className="ledger-input"
              disabled={!!editing}
              value={form.orderId}
              onChange={(e) => setForm({ ...form, orderId: e.target.value })}
            >
              <option value="">Select order…</option>
              {orders.filter((o) => !o.archived).map((o) => (
                <option key={o.id} value={o.id}>{o.refId} · {o.orderNumber} ({getProduct(o.productId)?.partCode})</option>
              ))}
            </select>
          </Field>
          <Field label="Material Lot Input" required>
            <select
              className="ledger-input"
              disabled={!!editing}
              value={form.materialLotId}
              onChange={(e) => setForm({ ...form, materialLotId: e.target.value })}
            >
              <option value="">Select material lot…</option>
              {materials.filter((m) => !m.archived && m.status !== 'Quarantined').map((m) => (
                <option key={m.id} value={m.id}>
                  {m.materialCode} ({m.supplierLot}) · Avail {calcAvailableMaterialKg(m)} kg
                </option>
              ))}
            </select>
          </Field>
          <Field label="Recorded Material Input (kg)" required>
            <input
              type="number"
              min={1}
              step="1"
              className="ledger-input font-mono"
              value={form.recordedMaterialInputKg}
              onChange={(e) => setForm({ ...form, recordedMaterialInputKg: Number(e.target.value) })}
            />
          </Field>
          <Field label="Output Quantity (pcs)" hint="Auto-fills output weight from unit weight if edited">
            <input
              type="number"
              min={0}
              className="ledger-input font-mono"
              value={form.outputQtyPcs}
              onChange={(e) => {
                const pcs = Number(e.target.value);
                const order = getOrder(form.orderId);
                const prod = order ? getProduct(order.productId) : undefined;
                setForm({
                  ...form,
                  outputQtyPcs: pcs,
                  outputWeightKg: prod ? Math.round(pcs * prod.unitWeightKg * 10) / 10 : form.outputWeightKg,
                });
              }}
            />
          </Field>
          <Field label="Output Weight (kg)">
            <input
              type="number"
              min={0}
              step="0.5"
              className="ledger-input font-mono"
              value={form.outputWeightKg}
              onChange={(e) => setForm({ ...form, outputWeightKg: Number(e.target.value) })}
            />
          </Field>
          <Field label="Runner / Return Scrap (kg)">
            <input
              type="number"
              min={0}
              step="0.5"
              className="ledger-input font-mono"
              value={form.runnerScrapWeightKg}
              onChange={(e) => setForm({ ...form, runnerScrapWeightKg: Number(e.target.value) })}
            />
          </Field>
          <Field label="Operator">
            <select className="ledger-input" value={form.operatorId} onChange={(e) => setForm({ ...form, operatorId: e.target.value })}>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.title})</option>
              ))}
            </select>
          </Field>
          <Field label="Shift">
            <select className="ledger-input" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftName })}>
              {SHIFTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Recorded Downtime (minutes)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.downtimeMinutes} onChange={(e) => setForm({ ...form, downtimeMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Status">
            <select className="ledger-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BatchStatus })}>
              {BATCH_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          {!editing && (
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 rounded-md border border-foundry-border bg-foundry-elevated px-3 py-2 text-xs dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
                <input
                  type="checkbox"
                  checked={form.autoIssueMaterial}
                  onChange={(e) => setForm({ ...form, autoIssueMaterial: e.target.checked })}
                  className="rounded text-copper-600 focus:ring-copper-500"
                />
                <span>Automatically deduct material input weight from the selected lot and append an Issue movement</span>
              </label>
            </div>
          )}
          <div className="sm:col-span-2">
            <Field label="Operational Observation Note">
              <textarea rows={2} className="ledger-input" value={form.observationNote} onChange={(e) => setForm({ ...form, observationNote: e.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Batch ${detail.batchId} (${detail.refId})` : ''}
        subtitle={detail ? `${getProduct(detail.productId)?.partCode ?? ''} · ${detail.shift}` : ''}
        footer={
          detail && canEdit ? (
            <select
              value={detail.status}
              onChange={(e) => {
                const next = e.target.value as BatchStatus;
                updateBatchStatus(detail.id, next);
                setDetail({ ...detail, status: next });
                toast.success('Status updated', `${detail.batchId} → ${next}`);
              }}
              className="ledger-input w-auto py-1.5 text-xs"
            >
              {BATCH_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ) : undefined
        }
      >
        {detail && (() => {
          const q = getBatchQualitySummary(detail.id, inspections, dispatches);
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-foundry-border bg-foundry-elevated p-3.5 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
                <div><div className="text-foundry-muted">Status</div><div className="mt-1"><StatusBadge value={detail.status} /></div></div>
                <div><div className="text-foundry-muted">Calculated Yield</div><div className="mt-1 font-mono text-base font-semibold text-copper-700 dark:text-copper-400">{formatPercent(calcBatchYieldPercent(detail))}</div></div>
                <div><div className="text-foundry-muted">Input Weight</div><div className="mt-1 font-mono font-semibold">{formatWeight(detail.recordedMaterialInputKg)}</div></div>
                <div><div className="text-foundry-muted">Output</div><div className="mt-1 font-mono font-semibold">{detail.outputQtyPcs} pcs · {formatWeight(detail.outputWeightKg)}</div></div>
                <div><div className="text-foundry-muted">Runner Scrap</div><div className="mt-1 font-mono">{formatWeight(detail.runnerScrapWeightKg)}</div></div>
                <div><div className="text-foundry-muted">Downtime</div><div className="mt-1 font-mono">{detail.downtimeMinutes} mins ({detail.downtimeReason})</div></div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2 dark:border-emerald-900 dark:bg-emerald-950/50">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300">Accepted</div>
                  <div className="font-mono text-base font-semibold text-emerald-800 dark:text-emerald-200">{q.acceptedQty}</div>
                </div>
                <div className="rounded-md border border-rose-200 bg-rose-50 p-2 dark:border-rose-900 dark:bg-rose-950/50">
                  <div className="text-[10px] text-rose-700 dark:text-rose-300">Rejected</div>
                  <div className="font-mono text-base font-semibold text-rose-800 dark:text-rose-200">{q.rejectedQty}</div>
                </div>
                <div className="rounded-md border border-amber-200 bg-amber-50 p-2 dark:border-amber-900 dark:bg-amber-950/50">
                  <div className="text-[10px] text-amber-700 dark:text-amber-300">Hold</div>
                  <div className="font-mono text-base font-semibold text-amber-800 dark:text-amber-200">{q.holdQty}</div>
                </div>
                <div className="rounded-md border border-sky-200 bg-sky-50 p-2 dark:border-sky-900 dark:bg-sky-950/50">
                  <div className="text-[10px] text-sky-700 dark:text-sky-300">Available Ship</div>
                  <div className="font-mono text-base font-semibold text-sky-800 dark:text-sky-200">{q.availableToDispatchQty}</div>
                </div>
              </div>
              <div className="rounded-md border border-foundry-border p-3 dark:border-foundry-graphite-border">
                <div className="font-semibold text-foundry-muted">Observation Note</div>
                <p className="mt-1">{detail.observationNote || '—'}</p>
              </div>
            </div>
          );
        })()}
      </Drawer>
    </div>
  );
};
