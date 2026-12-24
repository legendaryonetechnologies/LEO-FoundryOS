import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Printer, IndianRupee, CheckCircle2, Ban } from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { DispatchRecord } from '../types/foundry';
import { calcDispatchFinancials, getBatchQualitySummary } from '../lib/calculations';
import { canAccess } from '../lib/permissions';
import { formatDate, formatINR, formatPercent, todayISO } from '../lib/format';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { BrandLogo } from '../components/ui/BrandLogo';
import { useToast } from '../components/ui/ToastProvider';

export const DispatchesPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    activeBranchId,
    businessProfile,
    policies,
    dispatches,
    orders,
    batches,
    customers,
    products,
    inspections,
    createDispatch,
    postInvoice,
    voidInvoice,
    recordPayment,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'dispatches', 'create');
  const canApprove = canAccess(activeRole, 'dispatches', 'approve');
  const canExport = canAccess(activeRole, 'dispatches', 'export');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [payModal, setPayModal] = useState<DispatchRecord | null>(null);
  const [printDoc, setPrintDoc] = useState<DispatchRecord | null>(null);

  const [form, setForm] = useState({
    orderId: '',
    batchId: '',
    dispatchDate: todayISO(),
    deliveredQty: 10,
    unitCostEstimateInr: 900,
    sellingRateInr: 1280,
    discountInr: 0,
    taxPercent: policies.defaultTaxPercent,
    transporterNote: '',
    postImmediately: true,
  });

  const [payForm, setPayForm] = useState({
    date: todayISO(),
    amountInr: 0,
    mode: 'NEFT / RTGS (Demo)' as const,
    reference: 'DEMO-REF-001',
  });

  const getOrder = (id: string) => orders.find((o) => o.id === id);
  const getBatch = (id: string) => batches.find((b) => b.id === id);
  const getCustomer = (id: string) => customers.find((c) => c.id === id);
  const getProduct = (id: string) => products.find((p) => p.id === id);

  const eligibleBatches = useMemo(() => {
    return batches
      .filter((b) => !b.archived)
      .map((b) => ({ batch: b, summary: getBatchQualitySummary(b.id, inspections, dispatches) }))
      .filter((x) => x.summary.availableToDispatchQty > 0);
  }, [batches, inspections, dispatches]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dispatches
      .filter((d) => !d.archived)
      .filter((d) => (activeBranchId === 'all' ? true : d.branchId === activeBranchId))
      .filter((d) => (statusFilter === 'ALL' ? true : d.invoiceStatus === statusFilter))
      .filter(
        (d) =>
          !q ||
          `${d.refId} ${d.invoiceNumber} ${d.challanNo} ${getCustomer(d.customerId)?.name ?? ''} ${getBatch(d.batchId)?.batchId ?? ''}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => b.dispatchDate.localeCompare(a.dispatchDate));
  }, [dispatches, activeBranchId, query, statusFilter, customers, batches]);

  const openCreate = () => {
    const first = eligibleBatches[0];
    const order = first ? getOrder(first.batch.orderId) : orders[0];
    const prod = order ? getProduct(order.productId) : undefined;
    setForm({
      orderId: order?.id ?? '',
      batchId: first?.batch.id ?? '',
      dispatchDate: todayISO(),
      deliveredQty: first ? Math.min(20, first.summary.availableToDispatchQty) : 0,
      unitCostEstimateInr: prod ? Math.round(prod.standardRateInr * 0.72) : 0,
      sellingRateInr: order?.unitRateSnapshotInr ?? prod?.standardRateInr ?? 0,
      discountInr: 0,
      taxPercent: policies.defaultTaxPercent,
      transporterNote: 'Demo dispatch challan',
      postImmediately: true,
    });
    setFormOpen(true);
  };

  const selectedBatchSummary = form.batchId
    ? getBatchQualitySummary(form.batchId, inspections, dispatches)
    : null;

  const handleSaveDispatch = () => {
    const res = createDispatch({
      ...form,
      deliveredQty: Number(form.deliveredQty),
      unitCostEstimateInr: Number(form.unitCostEstimateInr),
      sellingRateInr: Number(form.sellingRateInr),
      discountInr: Number(form.discountInr),
      taxPercent: Number(form.taxPercent),
    });
    if (!res.ok) return toast.error('Dispatch blocked', res.error);
    toast.success('Dispatch created', `${res.data?.invoiceNumber} generated.`);
    setFormOpen(false);
  };

  const handleSavePayment = () => {
    if (!payModal) return;
    const res = recordPayment(payModal.id, {
      date: payForm.date,
      amountInr: Number(payForm.amountInr),
      mode: payForm.mode,
      reference: payForm.reference,
    });
    if (!res.ok) return toast.error('Payment failed', res.error);
    toast.success('Demo payment recorded', `Recorded ${formatINR(payForm.amountInr)} against ${payModal.invoiceNumber}.`);
    setPayModal(null);
  };

  const totals = useMemo(() => {
    const posted = filtered.filter((d) => d.invoiceStatus === 'Posted');
    return posted.reduce(
      (acc, d) => {
        const f = calcDispatchFinancials(d);
        acc.revenue += f.taxableAmountInr;
        acc.margin += f.marginInr;
        acc.outstanding += f.outstandingInr;
        return acc;
      },
      { revenue: 0, margin: 0, outstanding: 0 }
    );
  }, [filtered]);

  return (
    <div>
      <PageHeader
        title="Dispatch & Costing"
        description="Ship only QA-accepted batch stock. Tracks unit cost estimates, GST (demo config), margins, and payment balances."
        actions={
          <>
            {canExport && (
              <button
                onClick={() => {
                  exportToCSV(
                    'leo-foundryos-dispatches',
                    filtered.map((d) => {
                      const f = calcDispatchFinancials(d);
                      return {
                        RefID: d.refId,
                        Invoice: d.invoiceNumber,
                        Challan: d.challanNo,
                        Customer: getCustomer(d.customerId)?.name ?? '',
                        Batch: getBatch(d.batchId)?.batchId ?? '',
                        Qty: d.deliveredQty,
                        TaxableINR: f.taxableAmountInr,
                        GSTINR: f.taxAmountInr,
                        PayableINR: f.payableInr,
                        PaidINR: f.paidInr,
                        OutstandingINR: f.outstandingInr,
                        MarginINR: f.marginInr,
                        MarginPct: f.marginPercent,
                        InvoiceStatus: d.invoiceStatus,
                        PaymentStatus: d.paymentStatus,
                      };
                    })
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
                <Plus className="h-3.5 w-3.5" /> New Dispatch
              </button>
            )}
          </>
        }
      />

      {/* Financial Summary Strip */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="ledger-card p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-foundry-muted">Posted Taxable Revenue</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatINR(totals.revenue)}</div>
        </div>
        <div className="ledger-card p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-foundry-muted">Estimated Gross Margin</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{formatINR(totals.margin)}</div>
        </div>
        <div className="ledger-card p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-foundry-muted">Outstanding Balance (Demo)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">{formatINR(totals.outstanding)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="ledger-card mb-4 flex flex-wrap items-center gap-2.5 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foundry-muted" />
          <input
            className="ledger-input py-1.5 pl-8 text-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice, challan, batch, customer…"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="ledger-input w-auto py-1.5 text-xs">
          <option value="ALL">All Invoice Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Posted">Posted</option>
          <option value="Void">Void</option>
        </select>
      </div>

      {/* Table */}
      <div className="ledger-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
              <tr>
                <th className="ledger-th">Ref / Invoice</th>
                <th className="ledger-th">Order / Batch</th>
                <th className="ledger-th">Customer</th>
                <th className="ledger-th text-right">Qty</th>
                <th className="ledger-th text-right">Payable (incl. GST)</th>
                <th className="ledger-th text-right">Margin</th>
                <th className="ledger-th">Invoice</th>
                <th className="ledger-th">Payment</th>
                <th className="ledger-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState title="No dispatch records" description="Create a dispatch from an accepted casting batch." />
                  </td>
                </tr>
              ) : (
                filtered.map((d) => {
                  const fin = calcDispatchFinancials(d);
                  return (
                    <tr key={d.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                      <td className="ledger-td">
                        <div className="font-mono text-xs font-semibold text-copper-700 dark:text-copper-400">{d.invoiceNumber}</div>
                        <div className="font-mono text-[10px] text-foundry-muted">{d.refId} · {d.challanNo}</div>
                      </td>
                      <td className="ledger-td">
                        <div className="font-mono text-xs">{getOrder(d.orderId)?.refId ?? '—'}</div>
                        <div className="font-mono text-[10px] text-foundry-muted">Batch {getBatch(d.batchId)?.batchId ?? '—'}</div>
                      </td>
                      <td className="ledger-td text-xs">{getCustomer(d.customerId)?.name ?? '—'}</td>
                      <td className="ledger-td text-right font-mono text-xs tabular-nums">{d.deliveredQty} pcs</td>
                      <td className="ledger-td text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold">{formatINR(fin.payableInr)}</div>
                        {fin.outstandingInr > 0 && d.invoiceStatus === 'Posted' && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-400">Due {formatINR(fin.outstandingInr)}</div>
                        )}
                      </td>
                      <td className="ledger-td text-right font-mono text-xs tabular-nums">
                        <div className="text-emerald-700 dark:text-emerald-400">{formatINR(fin.marginInr)}</div>
                        <div className="text-[10px] text-foundry-muted">{formatPercent(fin.marginPercent)}</div>
                      </td>
                      <td className="ledger-td"><StatusBadge value={d.invoiceStatus} /></td>
                      <td className="ledger-td"><StatusBadge value={d.paymentStatus} /></td>
                      <td className="ledger-td text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setPrintDoc(d)}
                            className="rounded p-1.5 text-foundry-muted hover:bg-foundry-canvas hover:text-foundry-ink"
                            title="Print / Preview Challan & Invoice"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {d.invoiceStatus === 'Draft' && canApprove && (
                            <button
                              onClick={() => {
                                postInvoice(d.id);
                                toast.success('Invoice posted', d.invoiceNumber);
                              }}
                              className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                              title="Post invoice"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {d.invoiceStatus === 'Posted' && fin.outstandingInr > 0 && canCreate && (
                            <button
                              onClick={() => {
                                setPayModal(d);
                                setPayForm({
                                  date: todayISO(),
                                  amountInr: fin.outstandingInr,
                                  mode: 'NEFT / RTGS (Demo)',
                                  reference: `DEMO-UTR-${Math.floor(10000 + Math.random() * 89999)}`,
                                });
                              }}
                              className="rounded p-1.5 text-copper-700 hover:bg-copper-50 dark:hover:bg-copper-900/40"
                              title="Record demo payment"
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {d.invoiceStatus !== 'Void' && d.payments.length === 0 && canApprove && (
                            <button
                              onClick={() => {
                                const r = voidInvoice(d.id, 'Reversed via UI');
                                if (!r.ok) return toast.error('Blocked', r.error);
                                toast.info('Invoice voided', d.invoiceNumber);
                              }}
                              className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              title="Void invoice"
                            >
                              <Ban className="h-3.5 w-3.5" />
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
      </div>

      {/* Create Dispatch Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Create Dispatch & Costing Record"
        subtitle="Strict guard: only QA-accepted batch stock can be shipped."
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="ledger-btn-secondary">Cancel</button>
            <button onClick={handleSaveDispatch} className="ledger-btn-primary">Create Dispatch</button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Accepted Batch (available qty shown)" required>
            <select
              className="ledger-input"
              value={form.batchId}
              onChange={(e) => {
                const bid = e.target.value;
                const match = eligibleBatches.find((x) => x.batch.id === bid);
                const ord = match ? getOrder(match.batch.orderId) : undefined;
                const prod = ord ? getProduct(ord.productId) : undefined;
                setForm({
                  ...form,
                  batchId: bid,
                  orderId: ord?.id ?? form.orderId,
                  deliveredQty: match ? Math.min(20, match.summary.availableToDispatchQty) : 0,
                  sellingRateInr: ord?.unitRateSnapshotInr ?? prod?.standardRateInr ?? form.sellingRateInr,
                });
              }}
            >
              <option value="">Select accepted batch…</option>
              {eligibleBatches.map(({ batch, summary }) => (
                <option key={batch.id} value={batch.id}>
                  {batch.batchId} · {getProduct(batch.productId)?.partCode} — {summary.availableToDispatchQty} pcs avail
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dispatch Date" required>
            <input type="date" className="ledger-input font-mono" value={form.dispatchDate} onChange={(e) => setForm({ ...form, dispatchDate: e.target.value })} />
          </Field>
          <Field
            label="Delivered Quantity (pcs)"
            required
            hint={selectedBatchSummary ? `Max available accepted stock: ${selectedBatchSummary.availableToDispatchQty} pcs` : undefined}
          >
            <input type="number" min={1} className="ledger-input font-mono" value={form.deliveredQty} onChange={(e) => setForm({ ...form, deliveredQty: Number(e.target.value) })} />
          </Field>
          <Field label="Unit Cost Estimate (₹)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.unitCostEstimateInr} onChange={(e) => setForm({ ...form, unitCostEstimateInr: Number(e.target.value) })} />
          </Field>
          <Field label="Selling Rate (₹ / unit)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.sellingRateInr} onChange={(e) => setForm({ ...form, sellingRateInr: Number(e.target.value) })} />
          </Field>
          <Field label="Discount (₹)">
            <input type="number" min={0} className="ledger-input font-mono" value={form.discountInr} onChange={(e) => setForm({ ...form, discountInr: Number(e.target.value) })} />
          </Field>
          <Field label="GST % (Demo Config)">
            <input type="number" min={0} max={28} className="ledger-input font-mono" value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })} />
          </Field>
          <Field label="Transporter / Vehicle Note">
            <input className="ledger-input" value={form.transporterNote} onChange={(e) => setForm({ ...form, transporterNote: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.postImmediately}
                onChange={(e) => setForm({ ...form, postImmediately: e.target.checked })}
                className="rounded text-copper-600"
              />
              Post invoice immediately (otherwise saved as Draft)
            </label>
          </div>
        </div>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={!!payModal}
        onClose={() => setPayModal(null)}
        title={`Record Demo Payment · ${payModal?.invoiceNumber ?? ''}`}
        subtitle="Simulated local entry only — no real bank transaction or gateway call occurs."
        size="sm"
        footer={
          <>
            <button onClick={() => setPayModal(null)} className="ledger-btn-secondary">Cancel</button>
            <button onClick={handleSavePayment} className="ledger-btn-primary">Record Payment</button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Payment Date">
            <input type="date" className="ledger-input font-mono" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
          </Field>
          <Field label="Amount (₹)">
            <input type="number" min={1} className="ledger-input font-mono" value={payForm.amountInr} onChange={(e) => setPayForm({ ...payForm, amountInr: Number(e.target.value) })} />
          </Field>
          <Field label="Reference (Demo)">
            <input className="ledger-input font-mono" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* Printable Challan / Invoice Modal */}
      <Modal
        open={!!printDoc}
        onClose={() => setPrintDoc(null)}
        title="Printable Dispatch Challan & Demo Invoice"
        size="lg"
        footer={
          <>
            <button onClick={() => setPrintDoc(null)} className="ledger-btn-secondary no-print">Close</button>
            <button onClick={() => window.print()} className="ledger-btn-primary no-print">
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </button>
          </>
        }
      >
        {printDoc && (() => {
          const fin = calcDispatchFinancials(printDoc);
          const cust = getCustomer(printDoc.customerId);
          const batch = getBatch(printDoc.batchId);
          return (
            <div className="print-sheet space-y-5 rounded-lg border border-foundry-border bg-white p-6 text-stone-900">
              <div className="flex items-start justify-between border-b border-stone-200 pb-4">
                <div className="flex items-center gap-3">
                  <BrandLogo logoUrl={businessProfile.logoUrl} size="lg" />
                  <div>
                    <div className="text-lg font-bold">{businessProfile.companyName}</div>
                    <div className="text-xs text-stone-600">{businessProfile.address}, {businessProfile.cityStatePin}</div>
                    <div className="text-xs text-stone-600">{businessProfile.phone} · {businessProfile.email}</div>
                    <div className="text-[11px] font-mono text-stone-500">GSTIN: {businessProfile.gstinDemo}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold uppercase tracking-wider text-copper-700">
                    Dispatch Invoice (Demo)
                  </div>
                  <div className="mt-1 font-mono text-base font-bold">{printDoc.invoiceNumber}</div>
                  <div className="font-mono text-xs text-stone-600">Challan: {printDoc.challanNo}</div>
                  <div className="text-xs text-stone-600">Date: {formatDate(printDoc.dispatchDate, policies.dateFormat)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-semibold uppercase tracking-wider text-stone-500">Billed To</div>
                  <div className="mt-1 font-semibold">{cust?.name}</div>
                  <div>{cust?.contactPerson} · {cust?.city}</div>
                  <div className="font-mono text-[11px] text-stone-500">{cust?.gstinDemo}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold uppercase tracking-wider text-stone-500">Traceability</div>
                  <div className="mt-1 font-mono">Order: {getOrder(printDoc.orderId)?.refId}</div>
                  <div className="font-mono">Batch: {batch?.batchId} ({batch?.refId})</div>
                  <div className="text-stone-600">{printDoc.transporterNote}</div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y border-stone-300 bg-stone-50">
                    <th className="px-2 py-2 text-left">Description</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Rate (₹)</th>
                    <th className="px-2 py-2 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {printDoc.lineItems.map((li) => (
                    <tr key={li.id} className="border-b border-stone-200">
                      <td className="px-2 py-2.5">{li.description}</td>
                      <td className="px-2 py-2.5 text-right font-mono">{li.qty}</td>
                      <td className="px-2 py-2.5 text-right font-mono">{formatINR(li.unitRateInr)}</td>
                      <td className="px-2 py-2.5 text-right font-mono">{formatINR(li.lineTotalInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="ml-auto max-w-xs space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatINR(fin.subtotalInr)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span className="font-mono">− {formatINR(fin.discountInr)}</span></div>
                <div className="flex justify-between"><span>Taxable Value</span><span className="font-mono">{formatINR(fin.taxableAmountInr)}</span></div>
                <div className="flex justify-between"><span>GST ({printDoc.taxPercent}% demo)</span><span className="font-mono">{formatINR(fin.taxAmountInr)}</span></div>
                <div className="flex justify-between border-t border-stone-300 pt-1.5 text-sm font-bold">
                  <span>Total Payable</span><span className="font-mono">{formatINR(fin.payableInr)}</span>
                </div>
                <div className="flex justify-between text-stone-600"><span>Paid</span><span className="font-mono">{formatINR(fin.paidInr)}</span></div>
                <div className="flex justify-between font-semibold"><span>Outstanding</span><span className="font-mono">{formatINR(fin.outstandingInr)}</span></div>
              </div>

              <div className="border-t border-stone-200 pt-3 text-center text-[10px] text-stone-500">
                DEMO DOCUMENT — GENERATED LOCALLY BY LEO FoundryOS · {businessProfile.tagline} · Powered by Legendary One
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
