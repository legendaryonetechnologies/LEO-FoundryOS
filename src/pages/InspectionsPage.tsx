import React, { useMemo, useState } from 'react';
import { Plus, Search, Download } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useFoundryStore } from '../store/useFoundryStore';
import { DefectCategory, InspectionDisposition } from '../types/foundry';
import { calcRejectionPareto } from '../lib/calculations';
import { canAccess } from '../lib/permissions';
import { formatDate, todayISO } from '../lib/format';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

export const InspectionsPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    activeBranchId,
    policies,
    inspections,
    batches,
    products,
    staff,
    defectCategories,
    createInspection,
    setInspectionDisposition,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'inspections', 'create');
  const canApprove = canAccess(activeRole, 'inspections', 'approve');
  const canExport = canAccess(activeRole, 'inspections', 'export');

  const [query, setQuery] = useState('');
  const [dispFilter, setDispFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);

  const [form, setForm] = useState({
    batchId: '',
    inspectionDate: todayISO(),
    sampleCount: 10,
    inspectedQty: 50,
    defectCategory: 'Surface Finish' as DefectCategory,
    acceptedQty: 45,
    rejectedQty: 3,
    holdQty: 2,
    reworkQty: 0,
    disposition: 'Partial Release' as InspectionDisposition,
    reviewerId: '',
    observationNote: '',
  });

  const getBatch = (id: string) => batches.find((b) => b.id === id);
  const getProduct = (id: string) => products.find((p) => p.id === id);
  const getReviewer = (id: string) => staff.find((s) => s.id === id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inspections
      .filter((i) => !i.archived)
      .filter((i) => (activeBranchId === 'all' ? true : i.branchId === activeBranchId))
      .filter((i) => (dispFilter === 'ALL' ? true : i.disposition === dispFilter))
      .filter(
        (i) =>
          !q ||
          `${i.refId} ${getBatch(i.batchId)?.batchId ?? ''} ${getProduct(i.productId)?.partCode ?? ''} ${i.defectCategory} ${i.disposition}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));
  }, [inspections, activeBranchId, query, dispFilter, batches, products]);

  const paretoData = useMemo(() => calcRejectionPareto(filtered), [filtered]);

  const sumReconciled =
    Number(form.acceptedQty) + Number(form.rejectedQty) + Number(form.holdQty) + Number(form.reworkQty);
  const balanced = sumReconciled === Number(form.inspectedQty);

  const openCreate = () => {
    const pendingBatch =
      batches.find((b) => !b.archived && ['Pending Inspection', 'Logged', 'In Progress'].includes(b.status)) ??
      batches.find((b) => !b.archived);
    const defaultQty = pendingBatch?.outputQtyPcs || 50;
    const qa = staff.find((s) => s.role === 'quality_inspector') ?? staff[0];
    setForm({
      batchId: pendingBatch?.id ?? '',
      inspectionDate: todayISO(),
      sampleCount: Math.max(5, Math.min(20, Math.round(defaultQty * 0.2))),
      inspectedQty: defaultQty,
      defectCategory: 'Surface Finish',
      acceptedQty: defaultQty,
      rejectedQty: 0,
      holdQty: 0,
      reworkQty: 0,
      disposition: 'Released',
      reviewerId: qa?.id ?? '',
      observationNote: '',
    });
    setFormOpen(true);
  };

  const handleSave = () => {
    const r = createInspection({
      batchId: form.batchId,
      productId: getBatch(form.batchId)?.productId ?? '',
      branchId: getBatch(form.batchId)?.branchId ?? 'br-cbe',
      inspectionDate: form.inspectionDate,
      sampleCount: Number(form.sampleCount),
      inspectedQty: Number(form.inspectedQty),
      defectCategory: form.defectCategory,
      acceptedQty: Number(form.acceptedQty),
      rejectedQty: Number(form.rejectedQty),
      holdQty: Number(form.holdQty),
      reworkQty: Number(form.reworkQty),
      disposition: form.disposition,
      reviewerId: form.reviewerId,
      observationNote: form.observationNote,
    });
    if (!r.ok) return toast.error('Inspection blocked', r.error);
    toast.success('Inspection recorded', `${r.data?.refId} updated batch status.`);
    setFormOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Inspection & Rejection"
        description="Separate accepted, rejected, hold, and rework quantities with live rejection Pareto analysis."
        actions={
          <>
            {canExport && (
              <button
                onClick={() => {
                  exportToCSV(
                    'leo-foundryos-inspections',
                    filtered.map((i) => ({
                      RefID: i.refId,
                      BatchID: getBatch(i.batchId)?.batchId ?? '',
                      Part: getProduct(i.productId)?.partCode ?? '',
                      Date: i.inspectionDate,
                      SampleCount: i.sampleCount,
                      InspectedQty: i.inspectedQty,
                      AcceptedQty: i.acceptedQty,
                      RejectedQty: i.rejectedQty,
                      HoldQty: i.holdQty,
                      ReworkQty: i.reworkQty,
                      DefectCategory: i.defectCategory,
                      Disposition: i.disposition,
                      Reviewer: getReviewer(i.reviewerId)?.name ?? '',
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
                <Plus className="h-3.5 w-3.5" /> Record Inspection
              </button>
            )}
          </>
        }
      />

      {/* Rejection Pareto Chart */}
      <div className="ledger-card mb-4 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">
              Rejection Pareto Analysis
            </h2>
            <p className="text-xs text-foundry-muted dark:text-[#9E9791]">
              Rejected casting count sorted by recorded defect category with cumulative percentage curve
            </p>
          </div>
          <div className="flex gap-3 text-xs font-mono">
            <span className="text-emerald-700 dark:text-emerald-400">
              Accepted: {filtered.reduce((s, i) => s + i.acceptedQty, 0)}
            </span>
            <span className="text-rose-700 dark:text-rose-400">
              Rejected: {filtered.reduce((s, i) => s + i.rejectedQty, 0)}
            </span>
            <span className="text-amber-700 dark:text-amber-400">
              Hold: {filtered.reduce((s, i) => s + i.holdQty, 0)}
            </span>
            <span className="text-indigo-700 dark:text-indigo-400">
              Rework: {filtered.reduce((s, i) => s + i.reworkQty, 0)}
            </span>
          </div>
        </div>
        {paretoData.length === 0 ? (
          <div className="py-10 text-center text-xs text-foundry-muted">
            No rejected quantities recorded in the current filter.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paretoData} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD5" strokeOpacity={0.6} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#78716C' }} angle={-12} textAnchor="end" interval={0} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#78716C' }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#78716C' }} />
                <Tooltip />
                <Bar yAxisId="left" dataKey="rejectedQty" name="Rejected Qty (pcs)" fill="#B91C1C" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="cumulativePercent" name="Cumulative %" stroke="#C86D2D" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="ledger-card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foundry-muted" />
          <input
            className="ledger-input py-1.5 pl-8 text-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ref, batch ID, part, defect category…"
          />
        </div>
        <select value={dispFilter} onChange={(e) => setDispFilter(e.target.value)} className="ledger-input w-auto py-1.5 text-xs">
          <option value="ALL">All Dispositions</option>
          <option value="Released">Released</option>
          <option value="Partial Release">Partial Release</option>
          <option value="Hold">Hold</option>
          <option value="Rework">Rework</option>
          <option value="Scrap">Scrap</option>
        </select>
      </div>

      {/* Table */}
      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
              <tr>
                <th className="ledger-th">Ref ID</th>
                <th className="ledger-th">Batch / Part</th>
                <th className="ledger-th text-right">Samples</th>
                <th className="ledger-th">Defect Category</th>
                <th className="ledger-th text-right">Acc / Rej / Hold / Rwk</th>
                <th className="ledger-th">Disposition</th>
                <th className="ledger-th">Reviewer</th>
                <th className="ledger-th">Date</th>
                {canApprove && <th className="ledger-th text-right">Quick Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState title="No inspection records" description="Record a quality check against a logged batch." />
                  </td>
                </tr>
              ) : (
                filtered.map((i) => (
                  <tr key={i.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                    <td className="ledger-td font-mono text-xs text-copper-700 dark:text-copper-400">{i.refId}</td>
                    <td className="ledger-td">
                      <div className="font-mono text-xs font-semibold">{getBatch(i.batchId)?.batchId ?? '—'}</div>
                      <div className="text-[11px] text-foundry-muted">{getProduct(i.productId)?.partCode}</div>
                    </td>
                    <td className="ledger-td text-right font-mono text-xs tabular-nums">{i.sampleCount}</td>
                    <td className="ledger-td text-xs">{i.defectCategory}</td>
                    <td className="ledger-td text-right font-mono text-xs tabular-nums">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">{i.acceptedQty}</span>
                      {' / '}
                      <span className="font-semibold text-rose-700 dark:text-rose-400">{i.rejectedQty}</span>
                      {' / '}
                      <span className="text-amber-700 dark:text-amber-400">{i.holdQty}</span>
                      {' / '}
                      <span className="text-indigo-700 dark:text-indigo-400">{i.reworkQty}</span>
                    </td>
                    <td className="ledger-td"><StatusBadge value={i.disposition} /></td>
                    <td className="ledger-td text-xs">{getReviewer(i.reviewerId)?.name ?? '—'}</td>
                    <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                      {formatDate(i.inspectionDate, policies.dateFormat)}
                    </td>
                    {canApprove && (
                      <td className="ledger-td text-right">
                        <select
                          value={i.disposition}
                          onChange={(e) => {
                            const next = e.target.value as InspectionDisposition;
                            setInspectionDisposition(i.id, next);
                            toast.success('Disposition updated', `${i.refId} → ${next}`);
                          }}
                          className="ledger-input w-auto py-1 text-[11px]"
                        >
                          <option value="Released">Released</option>
                          <option value="Partial Release">Partial Release</option>
                          <option value="Hold">Hold</option>
                          <option value="Rework">Rework</option>
                          <option value="Scrap">Scrap</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Inspection Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Record Quality Inspection"
        subtitle="Accepted + rejected + hold + rework quantities must reconcile exactly to inspected quantity."
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className={`font-mono text-xs font-medium ${balanced ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              Reconciled: {sumReconciled} / {form.inspectedQty} pcs
            </span>
            <div className="flex gap-2">
              <button onClick={() => setFormOpen(false)} className="ledger-btn-secondary">Cancel</button>
              <button onClick={handleSave} className="ledger-btn-primary">Save Inspection</button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Batch" required>
            <select className="ledger-input" value={form.batchId} onChange={(e) => {
              const b = getBatch(e.target.value);
              const q = b?.outputQtyPcs || 50;
              setForm({ ...form, batchId: e.target.value, inspectedQty: q, acceptedQty: q, rejectedQty: 0, holdQty: 0, reworkQty: 0 });
            }}>
              {batches.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>{b.batchId} · {getProduct(b.productId)?.partCode} ({b.outputQtyPcs} pcs)</option>
              ))}
            </select>
          </Field>
          <Field label="Inspection Date" required>
            <input type="date" className="ledger-input font-mono" value={form.inspectionDate} onChange={(e) => setForm({ ...form, inspectionDate: e.target.value })} />
          </Field>
          <Field label="Sample Count">
            <input type="number" min={0} className="ledger-input font-mono" value={form.sampleCount} onChange={(e) => setForm({ ...form, sampleCount: Number(e.target.value) })} />
          </Field>
          <Field label="Total Inspected Qty (pcs)" required>
            <input type="number" min={1} className="ledger-input font-mono" value={form.inspectedQty} onChange={(e) => setForm({ ...form, inspectedQty: Number(e.target.value) })} />
          </Field>
          <Field label="Accepted Qty (pcs)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.acceptedQty} onChange={(e) => setForm({ ...form, acceptedQty: Number(e.target.value) })} />
          </Field>
          <Field label="Rejected Qty (pcs)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.rejectedQty} onChange={(e) => setForm({ ...form, rejectedQty: Number(e.target.value) })} />
          </Field>
          <Field label="Quality Hold Qty (pcs)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.holdQty} onChange={(e) => setForm({ ...form, holdQty: Number(e.target.value) })} />
          </Field>
          <Field label="Rework Qty (pcs)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.reworkQty} onChange={(e) => setForm({ ...form, reworkQty: Number(e.target.value) })} />
          </Field>
          <Field label="Primary Defect Category">
            <select className="ledger-input" value={form.defectCategory} onChange={(e) => setForm({ ...form, defectCategory: e.target.value as DefectCategory })}>
              {defectCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </Field>
          <Field label="Disposition">
            <select className="ledger-input" value={form.disposition} onChange={(e) => setForm({ ...form, disposition: e.target.value as InspectionDisposition })}>
              <option value="Released">Released</option>
              <option value="Partial Release">Partial Release</option>
              <option value="Hold">Hold</option>
              <option value="Rework">Rework</option>
              <option value="Scrap">Scrap</option>
            </select>
          </Field>
          <Field label="Reviewer">
            <select className="ledger-input" value={form.reviewerId} onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.title})</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Observation Note">
              <textarea rows={2} className="ledger-input" value={form.observationNote} onChange={(e) => setForm({ ...form, observationNote: e.target.value })} />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
};
