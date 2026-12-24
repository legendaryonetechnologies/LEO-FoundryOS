import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Copy, Archive, RotateCcw, Eye, Pencil } from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { ProductPattern, ProductStatus } from '../types/foundry';
import { canAccess } from '../lib/permissions';
import { formatDate, formatINR, formatWeight } from '../lib/format';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader, PaginationBar } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Drawer, Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

const EMPTY_FORM = {
  partCode: '',
  partName: '',
  alloyLabel: 'FG260 (Grey Iron)',
  patternId: '',
  drawingRevision: 'Rev A',
  unitWeightKg: 0,
  dimensionsNote: '',
  customerId: '',
  standardRateInr: 0,
  status: 'Active' as ProductStatus,
  revisionNote: '',
};

export const ProductsPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    policies,
    products,
    customers,
    orders,
    batches,
    createProduct,
    updateProduct,
    archiveProduct,
    duplicateProduct,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'products', 'create');
  const canEdit = canAccess(activeRole, 'products', 'edit');
  const canArchive = canAccess(activeRole, 'products', 'archive');
  const canExport = canAccess(activeRole, 'products', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'partCode' | 'unitWeightKg'>('updatedAt');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductPattern | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<ProductPattern | null>(null);

  const getCustomerName = (id: string) => customers.find((c) => c.id === id)?.name ?? '—';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => (showArchived ? true : !p.archived))
      .filter((p) => (statusFilter === 'ALL' ? true : p.status === statusFilter))
      .filter(
        (p) =>
          !q ||
          `${p.refId} ${p.partCode} ${p.partName} ${p.alloyLabel} ${p.patternId} ${getCustomerName(p.customerId)}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'partCode') return a.partCode.localeCompare(b.partCode);
        if (sortBy === 'unitWeightKg') return b.unitWeightKg - a.unitWeightKg;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [products, query, statusFilter, showArchived, sortBy, customers]);

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, customerId: customers[0]?.id ?? '' });
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (p: ProductPattern) => {
    setEditing(p);
    setForm({
      partCode: p.partCode,
      partName: p.partName,
      alloyLabel: p.alloyLabel,
      patternId: p.patternId,
      drawingRevision: p.drawingRevision,
      unitWeightKg: p.unitWeightKg,
      dimensionsNote: p.dimensionsNote,
      customerId: p.customerId,
      standardRateInr: p.standardRateInr,
      status: p.status,
      revisionNote: '',
    });
    setErrors({});
    setFormOpen(true);
  };

  const handleSave = () => {
    const errs: Record<string, string> = {};
    if (!form.partCode.trim()) errs.partCode = 'Part code is required.';
    if (!form.partName.trim()) errs.partName = 'Part name is required.';
    if (!form.alloyLabel.trim()) errs.alloyLabel = 'Alloy label is required.';
    if (!form.patternId.trim()) errs.patternId = 'Pattern ID is required.';
    if (!form.customerId) errs.customerId = 'Select a customer.';
    if (form.unitWeightKg < 0) errs.unitWeightKg = 'Unit weight must be nonnegative.';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    if (editing) {
      const res = updateProduct(
        editing.id,
        {
          partCode: form.partCode.trim(),
          partName: form.partName.trim(),
          alloyLabel: form.alloyLabel.trim(),
          patternId: form.patternId.trim(),
          drawingRevision: form.drawingRevision.trim(),
          unitWeightKg: Number(form.unitWeightKg),
          dimensionsNote: form.dimensionsNote.trim(),
          customerId: form.customerId,
          standardRateInr: Number(form.standardRateInr),
          status: form.status,
        },
        form.revisionNote
      );
      if (!res.ok) return toast.error('Update failed', res.error);
      toast.success('Pattern updated', `${form.partCode} saved.`);
    } else {
      const res = createProduct({
        partCode: form.partCode.trim(),
        partName: form.partName.trim(),
        alloyLabel: form.alloyLabel.trim(),
        patternId: form.patternId.trim(),
        drawingRevision: form.drawingRevision.trim() || 'Rev A',
        unitWeightKg: Number(form.unitWeightKg),
        dimensionsNote: form.dimensionsNote.trim(),
        customerId: form.customerId,
        standardRateInr: Number(form.standardRateInr),
        status: form.status,
      });
      if (!res.ok) return toast.error('Create failed', res.error);
      toast.success('Product added', `${res.data?.refId} created.`);
    }
    setFormOpen(false);
  };

  const handleExport = () => {
    exportToCSV(
      'leo-foundryos-products-patterns',
      filtered.map((p) => ({
        RefID: p.refId,
        PartCode: p.partCode,
        PartName: p.partName,
        AlloyLabel: p.alloyLabel,
        PatternID: p.patternId,
        DrawingRevision: p.drawingRevision,
        UnitWeightKg: p.unitWeightKg,
        StandardRateINR: p.standardRateInr,
        Customer: getCustomerName(p.customerId),
        Status: p.status,
        Updated: formatDate(p.updatedAt, policies.dateFormat),
      }))
    );
    toast.info('CSV exported', `Exported ${filtered.length} product records.`);
  };

  return (
    <div>
      <PageHeader
        title="Products & Patterns"
        description="Casting catalogue and drawing revision tracking. Stores reference labels only — no metallurgical process instructions."
        actions={
          <>
            {canExport && (
              <button onClick={handleExport} className="ledger-btn-secondary py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button onClick={openCreate} className="ledger-btn-primary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add Product / Pattern
              </button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <div className="ledger-card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foundry-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search ref, part code, alloy, pattern ID, customer…"
            className="ledger-input py-1.5 pl-8 text-xs"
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
          <option value="Active">Active</option>
          <option value="Revision Pending">Revision Pending</option>
          <option value="Obsolete">Obsolete</option>
          <option value="Archived">Archived</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="ledger-input w-auto py-1.5 text-xs"
        >
          <option value="updatedAt">Sort: Last Updated</option>
          <option value="partCode">Sort: Part Code</option>
          <option value="unitWeightKg">Sort: Unit Weight</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-foundry-muted dark:text-[#9E9791]">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-foundry-border-strong text-copper-600 focus:ring-copper-500"
          />
          Show archived
        </label>
      </div>

      {/* Ledger Table */}
      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
              <tr>
                <th className="ledger-th">Ref ID</th>
                <th className="ledger-th">Part Code</th>
                <th className="ledger-th">Alloy Label</th>
                <th className="ledger-th">Pattern ID</th>
                <th className="ledger-th">Rev</th>
                <th className="ledger-th text-right">Unit Wt</th>
                <th className="ledger-th">Dimensions Note</th>
                <th className="ledger-th">Status</th>
                <th className="ledger-th">Updated</th>
                <th className="ledger-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      title="No matching patterns"
                      description="Adjust your search or filters, or register a new casting product."
                      action={
                        canCreate ? (
                          <button onClick={openCreate} className="ledger-btn-primary text-xs">
                            <Plus className="h-3.5 w-3.5" /> Add Product
                          </button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                paged.map((p) => (
                  <tr key={p.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                    <td className="ledger-td font-mono text-xs font-medium text-copper-700 dark:text-copper-400">
                      {p.refId}
                    </td>
                    <td className="ledger-td">
                      <div className="font-mono text-xs font-semibold">{p.partCode}</div>
                      <div className="max-w-[180px] truncate text-[11px] text-foundry-muted dark:text-[#9E9791]">
                        {p.partName} · {getCustomerName(p.customerId)}
                      </div>
                    </td>
                    <td className="ledger-td text-xs">{p.alloyLabel}</td>
                    <td className="ledger-td font-mono text-xs">{p.patternId}</td>
                    <td className="ledger-td font-mono text-xs">{p.drawingRevision}</td>
                    <td className="ledger-td text-right font-mono text-xs tabular-nums">
                      {formatWeight(p.unitWeightKg)}
                    </td>
                    <td className="ledger-td max-w-[200px] truncate text-xs text-foundry-muted dark:text-[#9E9791]">
                      {p.dimensionsNote || '—'}
                    </td>
                    <td className="ledger-td">
                      <StatusBadge value={p.status} />
                    </td>
                    <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                      {formatDate(p.updatedAt, policies.dateFormat)}
                    </td>
                    <td className="ledger-td text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setDetail(p)}
                          className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-foundry-ink dark:hover:bg-foundry-graphite-elevated"
                          title="View details"
                          aria-label={`View ${p.partCode}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canEdit && !p.archived && (
                          <button
                            onClick={() => openEdit(p)}
                            className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-copper-700 dark:hover:bg-foundry-graphite-elevated"
                            title="Edit"
                            aria-label={`Edit ${p.partCode}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canCreate && !p.archived && (
                          <button
                            onClick={() => {
                              const r = duplicateProduct(p.id);
                              if (r.ok) toast.success('Duplicated', `Created ${r.data?.refId}`);
                            }}
                            className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-foundry-ink dark:hover:bg-foundry-graphite-elevated"
                            title="Duplicate"
                            aria-label={`Duplicate ${p.partCode}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            onClick={() => {
                              archiveProduct(p.id, !p.archived);
                              toast.info(p.archived ? 'Restored' : 'Archived', `${p.partCode} updated.`);
                            }}
                            className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-foundry-ink dark:hover:bg-foundry-graphite-elevated"
                            title={p.archived ? 'Restore' : 'Archive'}
                            aria-label={p.archived ? `Restore ${p.partCode}` : `Archive ${p.partCode}`}
                          >
                            {p.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
      </div>

      {/* Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.refId}` : 'Register Product / Pattern'}
        subtitle="Catalogue metadata only — do not enter dangerous metallurgical process instructions."
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="ledger-btn-secondary">
              Cancel
            </button>
            <button onClick={handleSave} className="ledger-btn-primary">
              {editing ? 'Save Changes' : 'Create Product'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Part Code" required error={errors.partCode}>
            <input
              className="ledger-input font-mono"
              value={form.partCode}
              onChange={(e) => setForm({ ...form, partCode: e.target.value })}
              placeholder="e.g. KPS-PH-120"
            />
          </Field>
          <Field label="Part Name" required error={errors.partName}>
            <input
              className="ledger-input"
              value={form.partName}
              onChange={(e) => setForm({ ...form, partName: e.target.value })}
              placeholder="e.g. Pump Impeller Cover"
            />
          </Field>
          <Field label="Alloy Label" required error={errors.alloyLabel}>
            <input
              className="ledger-input"
              value={form.alloyLabel}
              onChange={(e) => setForm({ ...form, alloyLabel: e.target.value })}
              placeholder="e.g. FG260 (Grey Iron)"
            />
          </Field>
          <Field label="Pattern ID" required error={errors.patternId}>
            <input
              className="ledger-input font-mono"
              value={form.patternId}
              onChange={(e) => setForm({ ...form, patternId: e.target.value })}
              placeholder="e.g. PTN-A030"
            />
          </Field>
          <Field label="Drawing Revision">
            <input
              className="ledger-input font-mono"
              value={form.drawingRevision}
              onChange={(e) => setForm({ ...form, drawingRevision: e.target.value })}
              placeholder="Rev A"
            />
          </Field>
          <Field label="Unit Weight (kg)" required error={errors.unitWeightKg}>
            <input
              type="number"
              min={0}
              step="0.1"
              className="ledger-input font-mono"
              value={form.unitWeightKg}
              onChange={(e) => setForm({ ...form, unitWeightKg: Number(e.target.value) })}
            />
          </Field>
          <Field label="Customer" required error={errors.customerId}>
            <select
              className="ledger-input"
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Standard Rate (₹ / unit)">
            <input
              type="number"
              min={0}
              step="1"
              className="ledger-input font-mono"
              value={form.standardRateInr}
              onChange={(e) => setForm({ ...form, standardRateInr: Number(e.target.value) })}
            />
          </Field>
          <Field label="Status">
            <select
              className="ledger-input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
            >
              <option value="Active">Active</option>
              <option value="Revision Pending">Revision Pending</option>
              <option value="Obsolete">Obsolete</option>
            </select>
          </Field>
          {editing && (
            <Field label="Revision Change Note" hint="Recorded if drawing revision changes">
              <input
                className="ledger-input"
                value={form.revisionNote}
                onChange={(e) => setForm({ ...form, revisionNote: e.target.value })}
                placeholder="Reason for revision update"
              />
            </Field>
          )}
          <div className="sm:col-span-2">
            <Field label="Dimensions Note">
              <textarea
                rows={3}
                className="ledger-input"
                value={form.dimensionsNote}
                onChange={(e) => setForm({ ...form, dimensionsNote: e.target.value })}
                placeholder="Catalogue dimensions and pattern notes…"
              />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.partCode} — ${detail.partName}` : ''}
        subtitle={detail ? `${detail.refId} · ${detail.patternId} · ${detail.drawingRevision}` : ''}
        footer={
          detail && canEdit && !detail.archived ? (
            <button
              className="ledger-btn-primary"
              onClick={() => {
                const p = detail;
                setDetail(null);
                openEdit(p);
              }}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit Pattern
            </button>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-foundry-border bg-foundry-elevated p-3.5 text-xs dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
              <div>
                <div className="text-foundry-muted">Status</div>
                <div className="mt-1"><StatusBadge value={detail.status} /></div>
              </div>
              <div>
                <div className="text-foundry-muted">Alloy Label</div>
                <div className="mt-1 font-medium">{detail.alloyLabel}</div>
              </div>
              <div>
                <div className="text-foundry-muted">Unit Weight</div>
                <div className="mt-1 font-mono font-medium">{formatWeight(detail.unitWeightKg)}</div>
              </div>
              <div>
                <div className="text-foundry-muted">Standard Rate</div>
                <div className="mt-1 font-mono font-medium">{formatINR(detail.standardRateInr)}</div>
              </div>
              <div className="col-span-2">
                <div className="text-foundry-muted">Customer</div>
                <div className="mt-1 font-medium">{getCustomerName(detail.customerId)}</div>
              </div>
              <div className="col-span-2">
                <div className="text-foundry-muted">Dimensions Note</div>
                <div className="mt-1 leading-relaxed">{detail.dimensionsNote || '—'}</div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-foundry-muted">
                Revision History
              </h3>
              <div className="divide-y divide-foundry-border rounded-lg border border-foundry-border dark:divide-foundry-graphite-border dark:border-foundry-graphite-border">
                {detail.revisionHistory.map((rev, i) => (
                  <div key={i} className="flex items-start justify-between gap-2 p-2.5 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-copper-700 dark:text-copper-400">{rev.revision}</span>
                      <span className="ml-2 text-foundry-ink dark:text-[#EDEBE8]">{rev.note}</span>
                      <div className="mt-0.5 text-[11px] text-foundry-muted">{rev.updatedBy}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-foundry-muted">
                      {formatDate(rev.date, policies.dateFormat)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-foundry-muted">
                Linked Orders ({orders.filter((o) => o.productId === detail.id).length}) & Batches ({batches.filter((b) => b.productId === detail.id).length})
              </h3>
              <div className="space-y-1.5">
                {orders.filter((o) => o.productId === detail.id).map((o) => (
                  <div key={o.id} className="flex items-center justify-between rounded-md border border-foundry-border px-3 py-2 text-xs dark:border-foundry-graphite-border">
                    <div>
                      <span className="font-mono font-semibold">{o.refId}</span>
                      <span className="ml-2 text-foundry-muted">{o.orderNumber} · {o.quantity} pcs</span>
                    </div>
                    <StatusBadge value={o.status} />
                  </div>
                ))}
                {orders.filter((o) => o.productId === detail.id).length === 0 && (
                  <p className="text-xs text-foundry-muted">No orders linked to this pattern yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
