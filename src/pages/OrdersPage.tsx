import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  LayoutList,
  Kanban,
  Eye,
  Pencil,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { FoundryOrder, OrderPriority, OrderStatus } from '../types/foundry';
import { canAccess } from '../lib/permissions';
import { formatDate, formatINR, todayISO } from '../lib/format';
import { getOrderDispatchSummary } from '../lib/calculations';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader, PaginationBar } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Drawer, Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

const ORDER_STAGES: OrderStatus[] = [
  'Draft',
  'Scheduled',
  'In Production',
  'Quality Hold',
  'Ready to Dispatch',
  'Partially Dispatched',
  'Dispatched',
];

export const OrdersPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    activeBranchId,
    policies,
    orders,
    products,
    customers,
    branches,
    batches,
    dispatches,
    createOrder,
    updateOrder,
    updateOrderStatus,
    archiveOrder,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'orders', 'create');
  const canEdit = canAccess(activeRole, 'orders', 'edit');
  const canArchive = canAccess(activeRole, 'orders', 'archive');
  const canExport = canAccess(activeRole, 'orders', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'queue'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FoundryOrder | null>(null);
  const [detail, setDetail] = useState<FoundryOrder | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    orderNumber: '',
    customerId: '',
    productId: '',
    branchId: '',
    quantity: 50,
    dueDate: todayISO(),
    priority: 'Normal' as OrderPriority,
    status: 'Scheduled' as OrderStatus,
    notes: '',
  });

  const getProduct = (id: string) => products.find((p) => p.id === id);
  const getCustomer = (id: string) => customers.find((c) => c.id === id);
  const getBatchCodes = (ids: string[]) =>
    ids.map((id) => batches.find((b) => b.id === id)?.batchId).filter(Boolean).join(', ') || 'Unallocated';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => !o.archived)
      .filter((o) => (activeBranchId === 'all' ? true : o.branchId === activeBranchId))
      .filter((o) => (statusFilter === 'ALL' ? true : o.status === statusFilter))
      .filter((o) => (priorityFilter === 'ALL' ? true : o.priority === priorityFilter))
      .filter(
        (o) =>
          !q ||
          `${o.refId} ${o.orderNumber} ${o.specSnapshot} ${getCustomer(o.customerId)?.name ?? ''}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [orders, activeBranchId, query, statusFilter, priorityFilter, customers]);

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    const firstProd = products.find((p) => !p.archived && p.status === 'Active');
    setEditing(null);
    setForm({
      orderNumber: `PO-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: firstProd?.customerId ?? customers[0]?.id ?? '',
      productId: firstProd?.id ?? '',
      branchId: activeBranchId === 'all' ? branches[0]?.id ?? 'br-cbe' : activeBranchId,
      quantity: 50,
      dueDate: todayISO(),
      priority: 'Normal',
      status: 'Scheduled',
      notes: '',
    });
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (o: FoundryOrder) => {
    setEditing(o);
    setForm({
      orderNumber: o.orderNumber,
      customerId: o.customerId,
      productId: o.productId,
      branchId: o.branchId,
      quantity: o.quantity,
      dueDate: o.dueDate,
      priority: o.priority,
      status: o.status,
      notes: o.notes,
    });
    setErrors({});
    setFormOpen(true);
  };

  const handleSave = () => {
    const errs: Record<string, string> = {};
    if (!form.orderNumber.trim()) errs.orderNumber = 'Order / PO number is required.';
    if (!form.productId) errs.productId = 'Select a product/pattern.';
    if (!form.customerId) errs.customerId = 'Select a customer.';
    if (form.quantity <= 0) errs.quantity = 'Quantity must be greater than zero.';
    if (!form.dueDate) errs.dueDate = 'Due date is required.';
    if (Object.keys(errs).length > 0) return setErrors(errs);

    if (editing) {
      const r = updateOrder(editing.id, {
        orderNumber: form.orderNumber.trim(),
        quantity: Number(form.quantity),
        dueDate: form.dueDate,
        priority: form.priority,
        status: form.status,
        branchId: form.branchId,
        notes: form.notes.trim(),
      });
      if (!r.ok) return toast.error('Update failed', r.error);
      toast.success('Order updated', `${editing.refId} saved.`);
    } else {
      const r = createOrder({
        orderNumber: form.orderNumber.trim(),
        customerId: form.customerId,
        productId: form.productId,
        branchId: form.branchId,
        quantity: Number(form.quantity),
        dueDate: form.dueDate,
        priority: form.priority,
        status: form.status,
        notes: form.notes.trim(),
      });
      if (!r.ok) return toast.error('Create failed', r.error);
      toast.success('Order created', `${r.data?.refId} added to queue.`);
    }
    setFormOpen(false);
  };

  const handleExport = () => {
    exportToCSV(
      'leo-foundryos-orders',
      filtered.map((o) => ({
        RefID: o.refId,
        OrderNumber: o.orderNumber,
        Customer: getCustomer(o.customerId)?.name ?? '',
        Part: getProduct(o.productId)?.partCode ?? '',
        Quantity: o.quantity,
        UnitRateINR: o.unitRateSnapshotInr,
        DueDate: o.dueDate,
        Batches: getBatchCodes(o.batchAllocationIds),
        Priority: o.priority,
        Status: o.status,
      }))
    );
    toast.info('CSV exported', `Exported ${filtered.length} orders.`);
  };

  return (
    <div>
      <PageHeader
        title="Orders & Scheduling"
        description="Customer order planning, batch allocation queue, and due-date tracking across plants."
        actions={
          <>
            <div className="inline-flex rounded-md border border-foundry-border-strong bg-white p-0.5 dark:border-foundry-graphite-border dark:bg-foundry-graphite">
              <button
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${viewMode === 'table' ? 'bg-copper-600 text-white' : 'text-foundry-muted hover:text-foundry-ink'}`}
              >
                <LayoutList className="h-3.5 w-3.5" /> Ledger
              </button>
              <button
                onClick={() => setViewMode('queue')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${viewMode === 'queue' ? 'bg-copper-600 text-white' : 'text-foundry-muted hover:text-foundry-ink'}`}
              >
                <Kanban className="h-3.5 w-3.5" /> Stage Queue
              </button>
            </div>
            {canExport && (
              <button onClick={handleExport} className="ledger-btn-secondary py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button onClick={openCreate} className="ledger-btn-primary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> New Order
              </button>
            )}
          </>
        }
      />

      {/* Filter bar */}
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
            placeholder="Search ref, PO number, part, customer…"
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
          <option value="ALL">All Stages</option>
          {ORDER_STAGES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="ledger-input w-auto py-1.5 text-xs"
        >
          <option value="ALL">All Priorities</option>
          <option value="Urgent">Urgent</option>
          <option value="High">High</option>
          <option value="Normal">Normal</option>
          <option value="Low">Low</option>
        </select>
      </div>

      {viewMode === 'table' ? (
        <div className="ledger-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Ref ID</th>
                  <th className="ledger-th">Order / PO</th>
                  <th className="ledger-th">Part</th>
                  <th className="ledger-th text-right">Qty / Bal</th>
                  <th className="ledger-th">Due Date</th>
                  <th className="ledger-th">Batch Allocation</th>
                  <th className="ledger-th">Priority</th>
                  <th className="ledger-th">Status</th>
                  <th className="ledger-th">Updated</th>
                  <th className="ledger-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={10}>
                      <EmptyState title="No orders found" description="Try clearing filters or create a new customer order." />
                    </td>
                  </tr>
                ) : (
                  paged.map((o) => {
                    const prod = getProduct(o.productId);
                    const disp = getOrderDispatchSummary(o, dispatches);
                    const overdue = !['Dispatched', 'Cancelled'].includes(o.status) && o.dueDate < '2026-12-24';
                    return (
                      <tr key={o.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                        <td className="ledger-td font-mono text-xs font-medium text-copper-700 dark:text-copper-400">
                          {o.refId}
                        </td>
                        <td className="ledger-td">
                          <div className="text-xs font-semibold">{o.orderNumber}</div>
                          <div className="max-w-[160px] truncate text-[11px] text-foundry-muted">{getCustomer(o.customerId)?.name}</div>
                        </td>
                        <td className="ledger-td">
                          <div className="font-mono text-xs">{prod?.partCode ?? '—'}</div>
                          <div className="max-w-[160px] truncate text-[11px] text-foundry-muted">{prod?.partName}</div>
                        </td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums">
                          <div>{o.quantity} pcs</div>
                          <div className="text-[10px] text-foundry-muted">bal {disp.balanceQty}</div>
                        </td>
                        <td className={`ledger-td whitespace-nowrap font-mono text-xs ${overdue ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}`}>
                          {formatDate(o.dueDate, policies.dateFormat)}
                        </td>
                        <td className="ledger-td font-mono text-xs text-foundry-muted">
                          {getBatchCodes(o.batchAllocationIds)}
                        </td>
                        <td className="ledger-td"><StatusBadge value={o.priority} /></td>
                        <td className="ledger-td"><StatusBadge value={o.status} /></td>
                        <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                          {formatDate(o.updatedAt, policies.dateFormat)}
                        </td>
                        <td className="ledger-td text-right">
                          <div className="inline-flex items-center gap-1">
                            <button onClick={() => setDetail(o)} className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas" title="View details">
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canEdit && (
                              <button onClick={() => openEdit(o)} className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-copper-700" title="Edit">
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canArchive && (
                              <button
                                onClick={() => {
                                  const r = archiveOrder(o.id, !o.archived);
                                  if (!r.ok) return toast.error('Action blocked', r.error);
                                  toast.info('Order archived', o.refId);
                                }}
                                className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas"
                                title={o.archived ? 'Restore' : 'Archive'}
                              >
                                {o.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {ORDER_STAGES.map((stage) => {
            const colOrders = filtered.filter((o) => o.status === stage);
            return (
              <div
                key={stage}
                className="w-64 shrink-0 rounded-lg border border-foundry-border bg-foundry-elevated p-2.5 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/60"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">{stage}</span>
                  <span className="rounded-full bg-foundry-canvas px-2 py-0.5 font-mono text-[10px] font-semibold dark:bg-foundry-graphite">
                    {colOrders.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colOrders.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => setDetail(o)}
                      className="ledger-card cursor-pointer p-2.5 transition hover:border-copper-400"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-semibold text-copper-700 dark:text-copper-400">
                          {o.refId}
                        </span>
                        <StatusBadge value={o.priority} />
                      </div>
                      <div className="mt-1 text-xs font-semibold">{o.orderNumber}</div>
                      <div className="truncate text-[11px] text-foundry-muted">{getProduct(o.productId)?.partCode} · {o.quantity} pcs</div>
                      <div className="mt-2 flex items-center justify-between text-[10px] text-foundry-muted">
                        <span>Due {formatDate(o.dueDate, policies.dateFormat)}</span>
                        <span className="font-mono">{o.batchAllocationIds.length} batch</span>
                      </div>
                    </div>
                  ))}
                  {colOrders.length === 0 && (
                    <div className="rounded border border-dashed border-foundry-border-strong p-3 text-center text-[11px] text-foundry-muted dark:border-foundry-graphite-border">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Order ${editing.refId}` : 'Create Foundry Order'}
        subtitle="Unit rate and drawing revision snapshot are captured from the selected pattern."
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="ledger-btn-secondary">Cancel</button>
            <button onClick={handleSave} className="ledger-btn-primary">{editing ? 'Save Changes' : 'Create Order'}</button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Order / Customer PO #" required error={errors.orderNumber}>
            <input
              className="ledger-input font-mono"
              value={form.orderNumber}
              onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
            />
          </Field>
          <Field label="Product / Pattern" required error={errors.productId}>
            <select
              className="ledger-input"
              disabled={!!editing}
              value={form.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const prod = getProduct(pid);
                setForm({
                  ...form,
                  productId: pid,
                  customerId: prod ? prod.customerId : form.customerId,
                });
              }}
            >
              <option value="">Select part/pattern…</option>
              {products.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partCode} — {p.partName} ({p.drawingRevision})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Customer" required error={errors.customerId}>
            <select
              className="ledger-input"
              disabled={!!editing}
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Plant / Branch">
            <select
              className="ledger-input"
              value={form.branchId}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </select>
          </Field>
          <Field label="Order Quantity (pcs)" required error={errors.quantity}>
            <input
              type="number"
              min={1}
              className="ledger-input font-mono"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
            />
          </Field>
          <Field label="Due Date" required error={errors.dueDate}>
            <input
              type="date"
              className="ledger-input font-mono"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </Field>
          <Field label="Priority">
            <select
              className="ledger-input"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as OrderPriority })}
            >
              <option value="Urgent">Urgent</option>
              <option value="High">High</option>
              <option value="Normal">Normal</option>
              <option value="Low">Low</option>
            </select>
          </Field>
          <Field label="Workflow Stage">
            <select
              className="ledger-input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as OrderStatus })}
            >
              {ORDER_STAGES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
              <option value="Cancelled">Cancelled</option>
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Scheduling Notes">
              <textarea
                rows={2}
                className="ledger-input"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.refId} · ${detail.orderNumber}` : ''}
        subtitle={detail ? detail.specSnapshot : ''}
        footer={
          detail && canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {detail.status !== 'Dispatched' && detail.status !== 'Cancelled' && (
                <select
                  value={detail.status}
                  onChange={(e) => {
                    const next = e.target.value as OrderStatus;
                    const r = updateOrderStatus(detail.id, next);
                    if (!r.ok) return toast.error('Blocked', r.error);
                    setDetail({ ...detail, status: next });
                    toast.success('Stage updated', `${detail.refId} → ${next}`);
                  }}
                  className="ledger-input w-auto py-1.5 text-xs"
                >
                  {ORDER_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                  <option value="Cancelled">Cancelled</option>
                </select>
              )}
              <button
                onClick={() => {
                  const o = detail;
                  setDetail(null);
                  openEdit(o);
                }}
                className="ledger-btn-primary text-xs"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit Order
              </button>
            </div>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-foundry-border bg-foundry-elevated p-3.5 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
              <div><div className="text-foundry-muted">Status</div><div className="mt-1"><StatusBadge value={detail.status} /></div></div>
              <div><div className="text-foundry-muted">Priority</div><div className="mt-1"><StatusBadge value={detail.priority} /></div></div>
              <div><div className="text-foundry-muted">Quantity</div><div className="mt-1 font-mono font-semibold">{detail.quantity} pcs</div></div>
              <div><div className="text-foundry-muted">Unit Rate Snapshot</div><div className="mt-1 font-mono font-semibold">{formatINR(detail.unitRateSnapshotInr)}</div></div>
              <div><div className="text-foundry-muted">Due Date</div><div className="mt-1 font-mono">{formatDate(detail.dueDate, policies.dateFormat)}</div></div>
              <div><div className="text-foundry-muted">Order Value (excl. GST)</div><div className="mt-1 font-mono font-semibold">{formatINR(detail.quantity * detail.unitRateSnapshotInr)}</div></div>
              <div className="col-span-2"><div className="text-foundry-muted">Customer</div><div className="mt-1 font-medium">{getCustomer(detail.customerId)?.name}</div></div>
              <div className="col-span-2"><div className="text-foundry-muted">Notes</div><div className="mt-1">{detail.notes || '—'}</div></div>
            </div>

            <div>
              <h3 className="mb-2 font-semibold uppercase tracking-wider text-foundry-muted">
                Allocated Batches ({detail.batchAllocationIds.length})
              </h3>
              <div className="space-y-1.5">
                {detail.batchAllocationIds.map((bid) => {
                  const b = batches.find((x) => x.id === bid);
                  if (!b) return null;
                  return (
                    <div key={b.id} className="flex items-center justify-between rounded-md border border-foundry-border px-3 py-2 dark:border-foundry-graphite-border">
                      <div>
                        <span className="font-mono font-semibold">{b.batchId}</span>
                        <span className="ml-2 text-foundry-muted">{b.outputQtyPcs} pcs · {b.shift}</span>
                      </div>
                      <StatusBadge value={b.status} />
                    </div>
                  );
                })}
                {detail.batchAllocationIds.length === 0 && (
                  <p className="text-foundry-muted">No batches allocated yet. Create one in Batch Production.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
