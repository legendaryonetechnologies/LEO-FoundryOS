import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, ArrowLeftRight, History, Boxes } from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { MaterialLot, MovementType } from '../types/foundry';
import { calcAvailableMaterialKg, deriveMaterialStatus } from '../lib/calculations';
import { canAccess } from '../lib/permissions';
import { formatDateTime, formatINR, formatWeight, todayISO } from '../lib/format';
import { exportToCSV } from '../lib/exportUtils';
import { EmptyState, Field, PageHeader } from '../components/ui/SharedUI';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

export const InventoryPage: React.FC = () => {
  const toast = useToast();
  const {
    activeRole,
    activeBranchId,
    policies,
    branches,
    materials,
    movements,
    batches,
    createMaterialLot,
    recordMaterialMovement,
  } = useFoundryStore();

  const canCreate = canAccess(activeRole, 'inventory', 'create');
  const canExport = canAccess(activeRole, 'inventory', 'export');

  const [tab, setTab] = useState<'lots' | 'ledger'>('lots');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [lotOpen, setLotOpen] = useState(false);
  const [movOpen, setMovOpen] = useState(false);
  const [selectedLot, setSelectedLot] = useState<MaterialLot | null>(null);

  const [lotForm, setLotForm] = useState({
    materialCode: '',
    materialName: '',
    supplierName: '',
    supplierLot: '',
    branchId: activeBranchId === 'all' ? 'br-cbe' : activeBranchId,
    receivedWeightKg: 1000,
    stockLocation: 'BAY-A1',
    unitCostInrPerKg: 55,
    reorderLevelKg: 300,
    receivedDate: todayISO(),
  });

  const [movForm, setMovForm] = useState({
    materialLotId: '',
    movementType: 'Issue to Batch' as MovementType,
    weightKg: 100,
    batchId: '',
    note: '',
  });

  const filteredLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials
      .filter((m) => !m.archived)
      .filter((m) => (activeBranchId === 'all' ? true : m.branchId === activeBranchId))
      .filter((m) => (statusFilter === 'ALL' ? true : deriveMaterialStatus(m) === statusFilter))
      .filter(
        (m) =>
          !q ||
          `${m.refId} ${m.materialCode} ${m.materialName} ${m.supplierLot} ${m.stockLocation}`
            .toLowerCase()
            .includes(q)
      );
  }, [materials, activeBranchId, query, statusFilter]);

  const filteredMovements = useMemo(() => {
    const lotMap = new Map(materials.map((m) => [m.id, m]));
    return movements.filter((mv) => {
      const lot = lotMap.get(mv.materialLotId);
      if (activeBranchId !== 'all' && lot && lot.branchId !== activeBranchId) return false;
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return `${mv.refId} ${mv.movementType} ${mv.note} ${lot?.materialCode ?? ''} ${lot?.supplierLot ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [movements, materials, activeBranchId, query]);

  const handleSaveLot = () => {
    const res = createMaterialLot({
      ...lotForm,
      receivedWeightKg: Number(lotForm.receivedWeightKg),
      unitCostInrPerKg: Number(lotForm.unitCostInrPerKg),
      reorderLevelKg: Number(lotForm.reorderLevelKg),
      status: 'Available',
    });
    if (!res.ok) return toast.error('Validation error', res.error);
    toast.success('Material lot received', `${res.data?.refId} logged to ledger.`);
    setLotOpen(false);
  };

  const openMovement = (lot: MaterialLot, type: MovementType = 'Issue to Batch') => {
    setSelectedLot(lot);
    setMovForm({
      materialLotId: lot.id,
      movementType: type,
      weightKg: 100,
      batchId: '',
      note: '',
    });
    setMovOpen(true);
  };

  const handleSaveMovement = () => {
    const res = recordMaterialMovement({
      materialLotId: movForm.materialLotId,
      movementType: movForm.movementType,
      weightKg: Number(movForm.weightKg),
      batchId: movForm.batchId || undefined,
      note: movForm.note,
    });
    if (!res.ok) return toast.error('Movement blocked', res.error);
    toast.success('Movement recorded', `${movForm.movementType}: ${movForm.weightKg} kg`);
    setMovOpen(false);
  };

  const handleExport = () => {
    if (tab === 'lots') {
      exportToCSV(
        'leo-foundryos-material-lots',
        filteredLots.map((m) => ({
          RefID: m.refId,
          MaterialCode: m.materialCode,
          MaterialName: m.materialName,
          SupplierLot: m.supplierLot,
          ReceivedKg: m.receivedWeightKg,
          IssuedKg: m.issuedQtyKg,
          ReturnedKg: m.returnedQtyKg,
          ScrapKg: m.scrapWeightKg,
          AvailableKg: calcAvailableMaterialKg(m),
          Location: m.stockLocation,
          Status: deriveMaterialStatus(m),
        }))
      );
    } else {
      exportToCSV(
        'leo-foundryos-inventory-movements',
        filteredMovements.map((mv) => ({
          RefID: mv.refId,
          Type: mv.movementType,
          WeightKg: mv.weightKg,
          SignedDeltaKg: mv.signedDeltaKg,
          RecordedBy: mv.recordedBy,
          Note: mv.note,
          Timestamp: mv.timestamp,
        }))
      );
    }
    toast.info('CSV exported');
  };

  return (
    <div>
      <PageHeader
        title="Material Inventory"
        description="Lot-level raw material stock, batch issues, returns, and separately recorded scrap reconciliation."
        actions={
          <>
            <div className="inline-flex rounded-md border border-foundry-border-strong bg-white p-0.5 dark:border-foundry-graphite-border dark:bg-foundry-graphite">
              <button
                onClick={() => setTab('lots')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${tab === 'lots' ? 'bg-copper-600 text-white' : 'text-foundry-muted'}`}
              >
                <Boxes className="h-3.5 w-3.5" /> Material Lots ({filteredLots.length})
              </button>
              <button
                onClick={() => setTab('ledger')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${tab === 'ledger' ? 'bg-copper-600 text-white' : 'text-foundry-muted'}`}
              >
                <History className="h-3.5 w-3.5" /> Movement Ledger ({filteredMovements.length})
              </button>
            </div>
            {canExport && (
              <button onClick={handleExport} className="ledger-btn-secondary py-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button onClick={() => setLotOpen(true)} className="ledger-btn-primary py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Receive Lot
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
            className="ledger-input py-1.5 pl-8 text-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search material code, supplier lot, bin location…"
          />
        </div>
        {tab === 'lots' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ledger-input w-auto py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="Available">Available</option>
            <option value="Partially Issued">Partially Issued</option>
            <option value="Low Stock">Low Stock</option>
            <option value="Quarantined">Quarantined</option>
            <option value="Exhausted">Exhausted</option>
          </select>
        )}
      </div>

      {tab === 'lots' ? (
        <div className="ledger-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Ref ID</th>
                  <th className="ledger-th">Material Code</th>
                  <th className="ledger-th">Supplier Lot</th>
                  <th className="ledger-th text-right">Received (kg)</th>
                  <th className="ledger-th text-right">Issued (kg)</th>
                  <th className="ledger-th text-right">Returned (kg)</th>
                  <th className="ledger-th text-right">Scrap (kg)</th>
                  <th className="ledger-th text-right">Available (kg)</th>
                  <th className="ledger-th">Location</th>
                  <th className="ledger-th">Status</th>
                  <th className="ledger-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {filteredLots.length === 0 ? (
                  <tr>
                    <td colSpan={11}>
                      <EmptyState title="No material lots" description="Receive a new supplier lot to start tracking stock movements." />
                    </td>
                  </tr>
                ) : (
                  filteredLots.map((m) => {
                    const avail = calcAvailableMaterialKg(m);
                    const status = deriveMaterialStatus(m);
                    return (
                      <tr key={m.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                        <td className="ledger-td font-mono text-xs font-medium text-copper-700 dark:text-copper-400">
                          {m.refId}
                        </td>
                        <td className="ledger-td">
                          <div className="font-mono text-xs font-semibold">{m.materialCode}</div>
                          <div className="max-w-[160px] truncate text-[11px] text-foundry-muted">{m.materialName}</div>
                        </td>
                        <td className="ledger-td">
                          <div className="font-mono text-xs">{m.supplierLot}</div>
                          <div className="text-[11px] text-foundry-muted">{formatINR(m.unitCostInrPerKg)}/kg</div>
                        </td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums">{formatWeight(m.receivedWeightKg)}</td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums">{formatWeight(m.issuedQtyKg)}</td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">{formatWeight(m.returnedQtyKg)}</td>
                        <td className="ledger-td text-right font-mono text-xs tabular-nums text-rose-700 dark:text-rose-400">{formatWeight(m.scrapWeightKg)}</td>
                        <td className="ledger-td text-right font-mono text-xs font-semibold tabular-nums">{formatWeight(avail)}</td>
                        <td className="ledger-td font-mono text-xs">{m.stockLocation}</td>
                        <td className="ledger-td"><StatusBadge value={status} /></td>
                        <td className="ledger-td text-right">
                          {canCreate && (
                            <button
                              onClick={() => openMovement(m)}
                              className="inline-flex items-center gap-1 rounded border border-foundry-border-strong px-2 py-1 text-[11px] font-medium hover:border-copper-500 hover:text-copper-700 dark:border-foundry-graphite-border"
                            >
                              <ArrowLeftRight className="h-3 w-3" /> Move
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="ledger-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Ref</th>
                  <th className="ledger-th">Timestamp</th>
                  <th className="ledger-th">Material Lot</th>
                  <th className="ledger-th">Movement Type</th>
                  <th className="ledger-th text-right">Signed Delta</th>
                  <th className="ledger-th">Recorded By</th>
                  <th className="ledger-th">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {filteredMovements.map((mv) => {
                  const lot = materials.find((m) => m.id === mv.materialLotId);
                  return (
                    <tr key={mv.id} className="hover:bg-foundry-elevated/60 dark:hover:bg-foundry-graphite-elevated/50">
                      <td className="ledger-td font-mono text-xs font-medium">{mv.refId}</td>
                      <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                        {formatDateTime(mv.timestamp, policies.dateFormat)}
                      </td>
                      <td className="ledger-td font-mono text-xs">{lot?.materialCode ?? '—'} · {lot?.supplierLot ?? ''}</td>
                      <td className="ledger-td text-xs font-medium">{mv.movementType}</td>
                      <td className={`ledger-td text-right font-mono text-xs font-semibold tabular-nums ${mv.signedDeltaKg >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {mv.signedDeltaKg >= 0 ? '+' : ''}{mv.signedDeltaKg} kg
                      </td>
                      <td className="ledger-td text-xs">{mv.recordedBy}</td>
                      <td className="ledger-td text-xs text-foundry-muted">{mv.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receive Lot Modal */}
      <Modal
        open={lotOpen}
        onClose={() => setLotOpen(false)}
        title="Receive Material Lot"
        subtitle="Creates the lot and records an initial Receipt entry in the append-only movement ledger."
        footer={
          <>
            <button onClick={() => setLotOpen(false)} className="ledger-btn-secondary">Cancel</button>
            <button onClick={handleSaveLot} className="ledger-btn-primary">Receive Lot</button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Material Code" required>
            <input className="ledger-input font-mono" value={lotForm.materialCode} onChange={(e) => setLotForm({ ...lotForm, materialCode: e.target.value })} placeholder="e.g. PI-FG-05" />
          </Field>
          <Field label="Material Name" required>
            <input className="ledger-input" value={lotForm.materialName} onChange={(e) => setLotForm({ ...lotForm, materialName: e.target.value })} placeholder="e.g. Pig Iron Ingot Grade A" />
          </Field>
          <Field label="Supplier Lot #" required>
            <input className="ledger-input font-mono" value={lotForm.supplierLot} onChange={(e) => setLotForm({ ...lotForm, supplierLot: e.target.value })} placeholder="e.g. KMS-2612-Z1" />
          </Field>
          <Field label="Supplier Name">
            <input className="ledger-input" value={lotForm.supplierName} onChange={(e) => setLotForm({ ...lotForm, supplierName: e.target.value })} />
          </Field>
          <Field label="Received Weight (kg)" required>
            <input type="number" min={1} className="ledger-input font-mono" value={lotForm.receivedWeightKg} onChange={(e) => setLotForm({ ...lotForm, receivedWeightKg: Number(e.target.value) })} />
          </Field>
          <Field label="Stock Location (Bin / Bay)">
            <input className="ledger-input font-mono" value={lotForm.stockLocation} onChange={(e) => setLotForm({ ...lotForm, stockLocation: e.target.value })} />
          </Field>
          <Field label="Unit Cost (₹/kg)">
            <input type="number" min={0} step="0.5" className="ledger-input font-mono" value={lotForm.unitCostInrPerKg} onChange={(e) => setLotForm({ ...lotForm, unitCostInrPerKg: Number(e.target.value) })} />
          </Field>
          <Field label="Reorder Level (kg)">
            <input type="number" min={0} className="ledger-input font-mono" value={lotForm.reorderLevelKg} onChange={(e) => setLotForm({ ...lotForm, reorderLevelKg: Number(e.target.value) })} />
          </Field>
          <Field label="Branch">
            <select className="ledger-input" value={lotForm.branchId} onChange={(e) => setLotForm({ ...lotForm, branchId: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Received Date">
            <input type="date" className="ledger-input font-mono" value={lotForm.receivedDate} onChange={(e) => setLotForm({ ...lotForm, receivedDate: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* Record Movement Modal */}
      <Modal
        open={movOpen}
        onClose={() => setMovOpen(false)}
        title={`Record Movement · ${selectedLot?.refId ?? ''}`}
        subtitle={selectedLot ? `${selectedLot.materialCode} (${selectedLot.supplierLot}) · Available: ${formatWeight(calcAvailableMaterialKg(selectedLot))}` : ''}
        footer={
          <>
            <button onClick={() => setMovOpen(false)} className="ledger-btn-secondary">Cancel</button>
            <button onClick={handleSaveMovement} className="ledger-btn-primary">Post Movement</button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Movement Type" required>
            <select
              className="ledger-input"
              value={movForm.movementType}
              onChange={(e) => setMovForm({ ...movForm, movementType: e.target.value as MovementType })}
            >
              <option value="Issue to Batch">Issue to Batch</option>
              <option value="Return from Batch">Return from Batch</option>
              <option value="Scrap Write-off">Scrap Write-off (separate)</option>
              <option value="Receipt">Additional Receipt</option>
              <option value="Adjustment">Signed Stock Adjustment</option>
            </select>
          </Field>
          <Field label="Weight (kg)" required>
            <input
              type="number"
              min={0.1}
              step="0.5"
              className="ledger-input font-mono"
              value={movForm.weightKg}
              onChange={(e) => setMovForm({ ...movForm, weightKg: Number(e.target.value) })}
            />
          </Field>
          <Field label="Link to Batch (optional)">
            <select className="ledger-input" value={movForm.batchId} onChange={(e) => setMovForm({ ...movForm, batchId: e.target.value })}>
              <option value="">None</option>
              {batches.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>{b.batchId} ({b.refId})</option>
              ))}
            </select>
          </Field>
          <Field label="Note / Reason">
            <input
              className="ledger-input"
              value={movForm.note}
              onChange={(e) => setMovForm({ ...movForm, note: e.target.value })}
              placeholder="e.g. Issued for shift A casting run"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
