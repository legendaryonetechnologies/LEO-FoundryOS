import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ActivityLogEntry,
  BatchProduction,
  BatchStatus,
  Branch,
  BusinessProfile,
  Customer,
  DefectCategory,
  DispatchPayment,
  DispatchRecord,
  FoundryOrder,
  FoundryStateData,
  InspectionDisposition,
  InspectionRecord,
  InventoryMovement,
  MaterialLot,
  MovementType,
  OrderStatus,
  PermissionModule,
  PolicySettings,
  ProductPattern,
  ReferenceFormats,
  UserRole,
} from '../types/foundry';
import { createSeedData, SCHEMA_VERSION } from '../data/seed';
import {
  calcAvailableMaterialKg,
  calcDispatchFinancials,
  deriveMaterialStatus,
  getBatchQualitySummary,
  getOrderDispatchSummary,
} from '../lib/calculations';
import { makeId, nextRefCode, roundCurrency } from '../lib/format';
import { ROLE_META } from '../lib/permissions';

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface FoundryStore extends FoundryStateData {
  // Session & UI state
  setActiveRole: (role: UserRole) => void;
  setActiveBranchId: (branchId: string | 'all') => void;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;

  // Settings
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => void;
  updateReferenceFormats: (patch: Partial<ReferenceFormats>) => void;
  updatePolicies: (patch: Partial<PolicySettings>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult<Branch>;
  addCustomer: (customer: Omit<Customer, 'id'>) => ActionResult<Customer>;
  addDefectCategory: (category: DefectCategory) => void;

  // Products & Patterns
  createProduct: (input: Omit<ProductPattern, 'id' | 'refId' | 'archived' | 'revisionHistory' | 'createdAt' | 'updatedAt'> & { refId?: string }) => ActionResult<ProductPattern>;
  updateProduct: (id: string, patch: Partial<ProductPattern>, revisionNote?: string) => ActionResult<ProductPattern>;
  archiveProduct: (id: string, archived: boolean) => ActionResult;
  duplicateProduct: (id: string) => ActionResult<ProductPattern>;

  // Orders & Scheduling
  createOrder: (input: Omit<FoundryOrder, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt' | 'batchAllocationIds' | 'unitRateSnapshotInr' | 'specSnapshot'> & { refId?: string }) => ActionResult<FoundryOrder>;
  updateOrder: (id: string, patch: Partial<FoundryOrder>) => ActionResult<FoundryOrder>;
  updateOrderStatus: (id: string, status: OrderStatus) => ActionResult;
  archiveOrder: (id: string, archived: boolean) => ActionResult;

  // Material Inventory & Movements
  createMaterialLot: (input: Omit<MaterialLot, 'id' | 'refId' | 'archived' | 'issuedQtyKg' | 'returnedQtyKg' | 'scrapWeightKg' | 'createdAt' | 'updatedAt'> & { refId?: string }) => ActionResult<MaterialLot>;
  updateMaterialLot: (id: string, patch: Partial<MaterialLot>) => ActionResult<MaterialLot>;
  recordMaterialMovement: (input: {
    materialLotId: string;
    movementType: MovementType;
    weightKg: number;
    batchId?: string;
    note: string;
  }) => ActionResult<InventoryMovement>;
  archiveMaterialLot: (id: string, archived: boolean) => ActionResult;

  // Batch Production
  createBatch: (input: Omit<BatchProduction, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'> & { autoIssueMaterial?: boolean; refId?: string }) => ActionResult<BatchProduction>;
  updateBatch: (id: string, patch: Partial<BatchProduction>) => ActionResult<BatchProduction>;
  updateBatchStatus: (id: string, status: BatchStatus) => ActionResult;
  archiveBatch: (id: string, archived: boolean) => ActionResult;

  // Inspection & Rejection
  createInspection: (input: Omit<InspectionRecord, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'> & { refId?: string }) => ActionResult<InspectionRecord>;
  updateInspection: (id: string, patch: Partial<InspectionRecord>) => ActionResult<InspectionRecord>;
  setInspectionDisposition: (id: string, disposition: InspectionDisposition) => ActionResult<InspectionRecord>;
  archiveInspection: (id: string, archived: boolean) => ActionResult;

  // Dispatch & Costing
  createDispatch: (input: {
    orderId: string;
    batchId: string;
    dispatchDate: string;
    deliveredQty: number;
    unitCostEstimateInr: number;
    sellingRateInr: number;
    discountInr: number;
    taxPercent: number;
    transporterNote: string;
    postImmediately?: boolean;
  }) => ActionResult<DispatchRecord>;
  postInvoice: (dispatchId: string) => ActionResult;
  voidInvoice: (dispatchId: string, reason: string) => ActionResult;
  recordPayment: (dispatchId: string, payment: Omit<DispatchPayment, 'id' | 'recordedBy'>) => ActionResult;
  archiveDispatch: (id: string, archived: boolean) => ActionResult;

  // Backup / Restore / Reset
  restoreFromBackup: (data: FoundryStateData) => ActionResult;
  resetDemoData: () => void;
}

function createActivity(
  state: FoundryStateData,
  module: PermissionModule,
  action: string,
  entityRef: string,
  details: string
): ActivityLogEntry {
  return {
    id: makeId('act'),
    timestamp: new Date().toISOString(),
    actorName: ROLE_META[state.activeRole].demoUserName,
    actorRole: state.activeRole,
    module,
    action,
    entityRef,
    details,
  };
}

export const useFoundryStore = create<FoundryStore>()(
  persist(
    (set, get) => ({
      ...createSeedData(),

      setActiveRole: (activeRole) =>
        set((s) => ({
          activeRole,
          activityLog: [
            createActivity({ ...s, activeRole }, 'settings', 'Role Switched (Demo)', activeRole, `Switched demo session to ${ROLE_META[activeRole].label}.`),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      setActiveBranchId: (activeBranchId) => set({ activeBranchId }),

      setTheme: (theme) =>
        set((s) => ({
          policies: { ...s.policies, theme },
        })),

      toggleTheme: () =>
        set((s) => ({
          policies: { ...s.policies, theme: s.policies.theme === 'dark' ? 'light' : 'dark' },
        })),

      updateBusinessProfile: (patch) =>
        set((s) => ({
          businessProfile: { ...s.businessProfile, ...patch },
          activityLog: [
            createActivity(s, 'settings', 'Business Profile Updated', 'PROFILE', 'Updated company profile used on printable documents.'),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      updateReferenceFormats: (patch) =>
        set((s) => ({
          referenceFormats: { ...s.referenceFormats, ...patch },
          activityLog: [
            createActivity(s, 'settings', 'Reference Formats Updated', 'FORMATS', 'Updated document prefix configuration.'),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      updatePolicies: (patch) =>
        set((s) => ({
          policies: { ...s.policies, ...patch },
          activityLog: [
            createActivity(s, 'settings', 'Policies Updated', 'POLICIES', 'Updated operational and tax demo configuration.'),
            ...s.activityLog,
          ].slice(0, 150),
        })),

      addBranch: (input) => {
        if (!input.name.trim() || !input.code.trim()) {
          return { ok: false, error: 'Branch code and name are required.' };
        }
        const branch: Branch = { ...input, id: makeId('br') };
        set((s) => ({
          branches: [...s.branches, branch],
          activityLog: [createActivity(s, 'settings', 'Branch Added', branch.code, `Added branch ${branch.name}.`), ...s.activityLog].slice(0, 150),
        }));
        return { ok: true, data: branch };
      },

      addCustomer: (input) => {
        if (!input.name.trim()) {
          return { ok: false, error: 'Customer name is required.' };
        }
        const customer: Customer = { ...input, id: makeId('cust') };
        set((s) => ({
          customers: [...s.customers, customer],
          activityLog: [createActivity(s, 'settings', 'Customer Added', customer.code, `Added customer ${customer.name}.`), ...s.activityLog].slice(0, 150),
        }));
        return { ok: true, data: customer };
      },

      addDefectCategory: (category) =>
        set((s) => {
          if (!category.trim() || s.defectCategories.includes(category)) return s;
          return { defectCategories: [...s.defectCategories, category] };
        }),

      // PRODUCTS & PATTERNS
      createProduct: (input) => {
        const s = get();
        if (!input.partCode.trim() || !input.patternId.trim() || !input.alloyLabel.trim()) {
          return { ok: false, error: 'Part code, alloy label, and pattern ID are required.' };
        }
        if (input.unitWeightKg < 0) {
          return { ok: false, error: 'Unit weight must be nonnegative.' };
        }
        const refId =
          input.refId?.trim() ||
          nextRefCode(s.referenceFormats.productPrefix, s.products.map((p) => p.refId));
        if (s.products.some((p) => p.refId === refId)) {
          return { ok: false, error: `Reference ID ${refId} already exists.` };
        }
        const now = new Date().toISOString();
        const product: ProductPattern = {
          ...input,
          id: makeId('prod'),
          refId,
          archived: false,
          revisionHistory: [
            {
              revision: input.drawingRevision || 'Rev A',
              date: now.slice(0, 10),
              note: 'Initial catalogue entry',
              updatedBy: ROLE_META[s.activeRole].demoUserName,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({
          products: [product, ...state.products],
          activityLog: [
            createActivity(state, 'products', 'Product Created', product.refId, `Created ${product.partCode} (${product.patternId}).`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: product };
      },

      updateProduct: (id, patch, revisionNote) => {
        const s = get();
        const existing = s.products.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Product record not found.' };
        if (patch.unitWeightKg !== undefined && patch.unitWeightKg < 0) {
          return { ok: false, error: 'Unit weight must be nonnegative.' };
        }
        const now = new Date().toISOString();
        const revChanged = patch.drawingRevision && patch.drawingRevision !== existing.drawingRevision;
        const updated: ProductPattern = {
          ...existing,
          ...patch,
          revisionHistory: revChanged
            ? [
                ...existing.revisionHistory,
                {
                  revision: patch.drawingRevision!,
                  date: now.slice(0, 10),
                  note: revisionNote?.trim() || 'Drawing revision updated',
                  updatedBy: ROLE_META[s.activeRole].demoUserName,
                },
              ]
            : existing.revisionHistory,
          updatedAt: now,
        };
        set((state) => ({
          products: state.products.map((p) => (p.id === id ? updated : p)),
          activityLog: [
            createActivity(state, 'products', 'Product Updated', updated.refId, `Updated ${updated.partCode}${revChanged ? ` to ${updated.drawingRevision}` : ''}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: updated };
      },

      archiveProduct: (id, archived) => {
        const s = get();
        const p = s.products.find((x) => x.id === id);
        if (!p) return { ok: false, error: 'Product not found.' };
        set((state) => ({
          products: state.products.map((x) =>
            x.id === id
              ? { ...x, archived, status: archived ? 'Archived' : 'Active', updatedAt: new Date().toISOString() }
              : x
          ),
          activityLog: [
            createActivity(state, 'products', archived ? 'Product Archived' : 'Product Restored', p.refId, `${archived ? 'Archived' : 'Restored'} ${p.partCode}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      duplicateProduct: (id) => {
        const s = get();
        const src = s.products.find((p) => p.id === id);
        if (!src) return { ok: false, error: 'Source product not found.' };
        return get().createProduct({
          partCode: `${src.partCode}-COPY`,
          partName: `${src.partName} (Copy)`,
          alloyLabel: src.alloyLabel,
          patternId: `${src.patternId}-C`,
          drawingRevision: src.drawingRevision,
          unitWeightKg: src.unitWeightKg,
          dimensionsNote: src.dimensionsNote,
          customerId: src.customerId,
          standardRateInr: src.standardRateInr,
          status: 'Revision Pending',
        });
      },

      // ORDERS & SCHEDULING
      createOrder: (input) => {
        const s = get();
        const product = s.products.find((p) => p.id === input.productId);
        if (!product) return { ok: false, error: 'Please select a valid product/pattern.' };
        if (!input.orderNumber.trim()) return { ok: false, error: 'Order / PO number is required.' };
        if (input.quantity <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };
        if (!input.dueDate) return { ok: false, error: 'Due date is required.' };

        const refId =
          input.refId?.trim() ||
          nextRefCode(s.referenceFormats.orderPrefix, s.orders.map((o) => o.refId));
        if (s.orders.some((o) => o.refId === refId)) {
          return { ok: false, error: `Order reference ${refId} already exists.` };
        }
        const now = new Date().toISOString();
        const order: FoundryOrder = {
          ...input,
          id: makeId('ord'),
          refId,
          unitRateSnapshotInr: product.standardRateInr,
          specSnapshot: `${product.partCode} · ${product.drawingRevision} · ${product.alloyLabel}`,
          batchAllocationIds: [],
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({
          orders: [order, ...state.orders],
          activityLog: [
            createActivity(state, 'orders', 'Order Created', order.refId, `Created order ${order.orderNumber} for ${order.quantity} pcs of ${product.partCode}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: order };
      },

      updateOrder: (id, patch) => {
        const s = get();
        const existing = s.orders.find((o) => o.id === id);
        if (!existing) return { ok: false, error: 'Order not found.' };
        if (patch.quantity !== undefined && patch.quantity <= 0) {
          return { ok: false, error: 'Quantity must be greater than zero.' };
        }
        const updated: FoundryOrder = {
          ...existing,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          orders: state.orders.map((o) => (o.id === id ? updated : o)),
          activityLog: [
            createActivity(state, 'orders', 'Order Updated', updated.refId, `Updated order ${updated.orderNumber}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: updated };
      },

      updateOrderStatus: (id, status) => {
        const s = get();
        const existing = s.orders.find((o) => o.id === id);
        if (!existing) return { ok: false, error: 'Order not found.' };
        if (status === 'Cancelled' && existing.status === 'Dispatched') {
          return { ok: false, error: 'Dispatched orders cannot be cancelled. Use reversal/return records instead.' };
        }
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === id ? { ...o, status, updatedAt: new Date().toISOString() } : o
          ),
          activityLog: [
            createActivity(state, 'orders', 'Order Stage Changed', existing.refId, `${existing.status} → ${status}`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveOrder: (id, archived) => {
        const s = get();
        const existing = s.orders.find((o) => o.id === id);
        if (!existing) return { ok: false, error: 'Order not found.' };
        if (archived && existing.status === 'Dispatched') {
          return { ok: false, error: 'Posted/dispatched orders remain in the ledger history; archive is blocked to protect traceability.' };
        }
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === id ? { ...o, archived, updatedAt: new Date().toISOString() } : o
          ),
          activityLog: [
            createActivity(state, 'orders', archived ? 'Order Archived' : 'Order Restored', existing.refId, `${archived ? 'Archived' : 'Restored'} ${existing.orderNumber}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // MATERIAL INVENTORY
      createMaterialLot: (input) => {
        const s = get();
        if (!input.materialCode.trim() || !input.supplierLot.trim()) {
          return { ok: false, error: 'Material code and supplier lot are required.' };
        }
        if (input.receivedWeightKg <= 0) {
          return { ok: false, error: 'Received weight must be greater than zero.' };
        }
        const refId =
          input.refId?.trim() ||
          nextRefCode(s.referenceFormats.materialPrefix, s.materials.map((m) => m.refId));
        if (s.materials.some((m) => m.refId === refId)) {
          return { ok: false, error: `Reference ID ${refId} already exists.` };
        }
        const now = new Date().toISOString();
        const lot: MaterialLot = {
          ...input,
          id: makeId('mat'),
          refId,
          issuedQtyKg: 0,
          returnedQtyKg: 0,
          scrapWeightKg: 0,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        lot.status = input.status === 'Quarantined' ? 'Quarantined' : deriveMaterialStatus(lot);
        const receiptMov: InventoryMovement = {
          id: makeId('mov'),
          refId: nextRefCode('MOV', s.movements.map((m) => m.refId)),
          materialLotId: lot.id,
          movementType: 'Receipt',
          weightKg: lot.receivedWeightKg,
          signedDeltaKg: lot.receivedWeightKg,
          note: `Initial receipt of supplier lot ${lot.supplierLot}`,
          recordedBy: ROLE_META[s.activeRole].demoUserName,
          timestamp: now,
        };
        set((state) => ({
          materials: [lot, ...state.materials],
          movements: [receiptMov, ...state.movements],
          activityLog: [
            createActivity(state, 'inventory', 'Material Lot Received', lot.refId, `Received ${lot.receivedWeightKg} kg of ${lot.materialCode} (${lot.supplierLot}).`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: lot };
      },

      updateMaterialLot: (id, patch) => {
        const s = get();
        const existing = s.materials.find((m) => m.id === id);
        if (!existing) return { ok: false, error: 'Material lot not found.' };
        const merged: MaterialLot = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        if (patch.status !== 'Quarantined' && merged.status !== 'Quarantined') {
          merged.status = deriveMaterialStatus(merged);
        }
        set((state) => ({
          materials: state.materials.map((m) => (m.id === id ? merged : m)),
          activityLog: [
            createActivity(state, 'inventory', 'Material Lot Updated', merged.refId, `Updated ${merged.materialCode} (${merged.stockLocation}).`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: merged };
      },

      recordMaterialMovement: ({ materialLotId, movementType, weightKg, batchId, note }) => {
        const s = get();
        const lot = s.materials.find((m) => m.id === materialLotId);
        if (!lot) return { ok: false, error: 'Material lot not found.' };
        if (weightKg <= 0) return { ok: false, error: 'Weight must be greater than zero.' };
        if (lot.status === 'Quarantined' && movementType === 'Issue to Batch') {
          return { ok: false, error: 'Cannot issue from a quarantined material lot.' };
        }
        const avail = calcAvailableMaterialKg(lot);
        if ((movementType === 'Issue to Batch' || movementType === 'Scrap Write-off') && weightKg > avail) {
          return { ok: false, error: `Insufficient available stock. Only ${avail} kg available on ${lot.refId}.` };
        }

        const updatedLot: MaterialLot = { ...lot, updatedAt: new Date().toISOString() };
        let signedDeltaKg = 0;
        switch (movementType) {
          case 'Receipt':
            updatedLot.receivedWeightKg = roundCurrency(updatedLot.receivedWeightKg + weightKg);
            signedDeltaKg = weightKg;
            break;
          case 'Issue to Batch':
            updatedLot.issuedQtyKg = roundCurrency(updatedLot.issuedQtyKg + weightKg);
            signedDeltaKg = -weightKg;
            break;
          case 'Return from Batch':
            updatedLot.returnedQtyKg = roundCurrency(updatedLot.returnedQtyKg + weightKg);
            signedDeltaKg = weightKg;
            break;
          case 'Scrap Write-off':
            updatedLot.scrapWeightKg = roundCurrency(updatedLot.scrapWeightKg + weightKg);
            signedDeltaKg = -weightKg;
            break;
          case 'Adjustment':
            updatedLot.receivedWeightKg = roundCurrency(updatedLot.receivedWeightKg + weightKg);
            signedDeltaKg = weightKg;
            break;
        }
        updatedLot.status = deriveMaterialStatus(updatedLot);

        const movement: InventoryMovement = {
          id: makeId('mov'),
          refId: nextRefCode('MOV', s.movements.map((m) => m.refId)),
          materialLotId,
          batchId,
          movementType,
          weightKg,
          signedDeltaKg,
          note: note.trim() || `${movementType} recorded`,
          recordedBy: ROLE_META[s.activeRole].demoUserName,
          timestamp: new Date().toISOString(),
        };

        set((state) => ({
          materials: state.materials.map((m) => (m.id === materialLotId ? updatedLot : m)),
          movements: [movement, ...state.movements],
          activityLog: [
            createActivity(state, 'inventory', movementType, lot.refId, `${movementType}: ${weightKg} kg on ${lot.materialCode}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: movement };
      },

      archiveMaterialLot: (id, archived) => {
        const s = get();
        const lot = s.materials.find((m) => m.id === id);
        if (!lot) return { ok: false, error: 'Material lot not found.' };
        set((state) => ({
          materials: state.materials.map((m) => (m.id === id ? { ...m, archived, updatedAt: new Date().toISOString() } : m)),
          activityLog: [
            createActivity(state, 'inventory', archived ? 'Lot Archived' : 'Lot Restored', lot.refId, `${archived ? 'Archived' : 'Restored'} ${lot.materialCode}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // BATCH PRODUCTION
      createBatch: ({ autoIssueMaterial, ...input }) => {
        const s = get();
        const order = s.orders.find((o) => o.id === input.orderId);
        if (!order) return { ok: false, error: 'Select a valid order to link this batch.' };
        const lot = s.materials.find((m) => m.id === input.materialLotId);
        if (!lot) return { ok: false, error: 'Select a valid material lot.' };
        if (!input.batchId.trim()) return { ok: false, error: 'Batch ID is required.' };
        if (s.batches.some((b) => b.batchId.toLowerCase() === input.batchId.trim().toLowerCase())) {
          return { ok: false, error: `Batch ID ${input.batchId} already exists.` };
        }
        if (input.recordedMaterialInputKg <= 0) {
          return { ok: false, error: 'Recorded material input (kg) must be greater than zero.' };
        }
        if (input.outputQtyPcs < 0 || input.outputWeightKg < 0 || input.runnerScrapWeightKg < 0) {
          return { ok: false, error: 'Output and scrap quantities must be nonnegative.' };
        }
        if (autoIssueMaterial) {
          const avail = calcAvailableMaterialKg(lot);
          if (lot.status === 'Quarantined') {
            return { ok: false, error: 'Cannot auto-issue from a quarantined material lot.' };
          }
          if (input.recordedMaterialInputKg > avail) {
            return { ok: false, error: `Insufficient material stock to auto-issue. Available: ${avail} kg.` };
          }
        }

        const refId =
          input.refId?.trim() ||
          nextRefCode(s.referenceFormats.batchPrefix, s.batches.map((b) => b.refId));
        const now = new Date().toISOString();
        const batch: BatchProduction = {
          ...input,
          productId: order.productId,
          id: makeId('bat'),
          refId,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => {
          const nextOrders = state.orders.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  batchAllocationIds: Array.from(new Set([...o.batchAllocationIds, batch.id])),
                  status:
                    ['Draft', 'Scheduled'].includes(o.status) && batch.status !== 'Planned'
                      ? 'In Production'
                      : o.status,
                  updatedAt: now,
                }
              : o
          );

          let nextMaterials = state.materials;
          let nextMovements = state.movements;
          if (autoIssueMaterial) {
            const updatedLot: MaterialLot = {
              ...lot,
              issuedQtyKg: roundCurrency(lot.issuedQtyKg + input.recordedMaterialInputKg),
              updatedAt: now,
            };
            updatedLot.status = deriveMaterialStatus(updatedLot);
            nextMaterials = state.materials.map((m) => (m.id === lot.id ? updatedLot : m));
            nextMovements = [
              {
                id: makeId('mov'),
                refId: nextRefCode('MOV', state.movements.map((m) => m.refId)),
                materialLotId: lot.id,
                batchId: batch.id,
                movementType: 'Issue to Batch',
                weightKg: input.recordedMaterialInputKg,
                signedDeltaKg: -input.recordedMaterialInputKg,
                note: `Auto-issued on batch ${batch.batchId} creation (${order.refId})`,
                recordedBy: ROLE_META[state.activeRole].demoUserName,
                timestamp: now,
              },
              ...state.movements,
            ];
          }

          return {
            batches: [batch, ...state.batches],
            orders: nextOrders,
            materials: nextMaterials,
            movements: nextMovements,
            activityLog: [
              createActivity(state, 'batches', 'Batch Created', batch.refId, `Logged batch ${batch.batchId} for ${order.refId} (${batch.outputQtyPcs} pcs).`),
              ...state.activityLog,
            ].slice(0, 150),
          };
        });
        return { ok: true, data: batch };
      },

      updateBatch: (id, patch) => {
        const s = get();
        const existing = s.batches.find((b) => b.id === id);
        if (!existing) return { ok: false, error: 'Batch not found.' };
        if (patch.recordedMaterialInputKg !== undefined && patch.recordedMaterialInputKg <= 0) {
          return { ok: false, error: 'Recorded material input must be greater than zero.' };
        }
        const updated: BatchProduction = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        set((state) => ({
          batches: state.batches.map((b) => (b.id === id ? updated : b)),
          activityLog: [
            createActivity(state, 'batches', 'Batch Updated', updated.refId, `Updated batch ${updated.batchId}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: updated };
      },

      updateBatchStatus: (id, status) => {
        const s = get();
        const existing = s.batches.find((b) => b.id === id);
        if (!existing) return { ok: false, error: 'Batch not found.' };
        set((state) => ({
          batches: state.batches.map((b) =>
            b.id === id ? { ...b, status, updatedAt: new Date().toISOString() } : b
          ),
          activityLog: [
            createActivity(state, 'batches', 'Batch Status Changed', existing.refId, `${existing.status} → ${status}`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveBatch: (id, archived) => {
        const s = get();
        const existing = s.batches.find((b) => b.id === id);
        if (!existing) return { ok: false, error: 'Batch not found.' };
        set((state) => ({
          batches: state.batches.map((b) => (b.id === id ? { ...b, archived, updatedAt: new Date().toISOString() } : b)),
          activityLog: [
            createActivity(state, 'batches', archived ? 'Batch Archived' : 'Batch Restored', existing.refId, `${archived ? 'Archived' : 'Restored'} ${existing.batchId}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // INSPECTION & REJECTION
      createInspection: (input) => {
        const s = get();
        const batch = s.batches.find((b) => b.id === input.batchId);
        if (!batch) return { ok: false, error: 'Please select a valid batch.' };
        if (input.inspectedQty <= 0) return { ok: false, error: 'Inspected quantity must be greater than zero.' };
        if (input.acceptedQty + input.rejectedQty + input.holdQty + input.reworkQty !== input.inspectedQty) {
          return {
            ok: false,
            error: `Quantities must reconcile: accepted (${input.acceptedQty}) + rejected (${input.rejectedQty}) + hold (${input.holdQty}) + rework (${input.reworkQty}) must equal inspected (${input.inspectedQty}).`,
          };
        }

        const refId =
          input.refId?.trim() ||
          nextRefCode(s.referenceFormats.inspectionPrefix, s.inspections.map((i) => i.refId));
        const now = new Date().toISOString();
        const record: InspectionRecord = {
          ...input,
          productId: batch.productId,
          branchId: batch.branchId,
          id: makeId('ins'),
          refId,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => {
          const nextBatchStatus: BatchStatus =
            record.disposition === 'Hold'
              ? 'Hold'
              : record.disposition === 'Released' || record.disposition === 'Partial Release'
                ? 'Released'
                : batch.status;

          const nextOrders = state.orders.map((o) => {
            if (o.id !== batch.orderId) return o;
            if (record.disposition === 'Hold') return { ...o, status: 'Quality Hold' as OrderStatus, updatedAt: now };
            if (
              (record.disposition === 'Released' || record.disposition === 'Partial Release') &&
              ['In Production', 'Quality Hold', 'Scheduled'].includes(o.status) &&
              record.acceptedQty > 0
            ) {
              return { ...o, status: 'Ready to Dispatch' as OrderStatus, updatedAt: now };
            }
            return o;
          });

          return {
            inspections: [record, ...state.inspections],
            batches: state.batches.map((b) =>
              b.id === batch.id ? { ...b, status: nextBatchStatus, updatedAt: now } : b
            ),
            orders: nextOrders,
            activityLog: [
              createActivity(
                state,
                'inspections',
                'Inspection Recorded',
                record.refId,
                `${batch.batchId}: ${record.acceptedQty} accepted, ${record.rejectedQty} rejected, ${record.holdQty} hold (${record.disposition}).`
              ),
              ...state.activityLog,
            ].slice(0, 150),
          };
        });
        return { ok: true, data: record };
      },

      updateInspection: (id, patch) => {
        const s = get();
        const existing = s.inspections.find((i) => i.id === id);
        if (!existing) return { ok: false, error: 'Inspection record not found.' };
        const merged = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        if (merged.acceptedQty + merged.rejectedQty + merged.holdQty + merged.reworkQty !== merged.inspectedQty) {
          return {
            ok: false,
            error: 'Accepted + rejected + hold + rework must equal inspected quantity.',
          };
        }
        set((state) => ({
          inspections: state.inspections.map((i) => (i.id === id ? merged : i)),
          activityLog: [
            createActivity(state, 'inspections', 'Inspection Updated', merged.refId, `Updated disposition to ${merged.disposition}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true, data: merged };
      },

      setInspectionDisposition: (id, disposition) => {
        const s = get();
        const existing = s.inspections.find((i) => i.id === id);
        if (!existing) return { ok: false, error: 'Inspection record not found.' };
        return get().updateInspection(id, { disposition });
      },

      archiveInspection: (id, archived) => {
        const s = get();
        const existing = s.inspections.find((i) => i.id === id);
        if (!existing) return { ok: false, error: 'Inspection not found.' };
        set((state) => ({
          inspections: state.inspections.map((i) => (i.id === id ? { ...i, archived, updatedAt: new Date().toISOString() } : i)),
          activityLog: [
            createActivity(state, 'inspections', archived ? 'Inspection Archived' : 'Inspection Restored', existing.refId, `${archived ? 'Archived' : 'Restored'} inspection record.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      // DISPATCH & COSTING
      createDispatch: (input) => {
        const s = get();
        const order = s.orders.find((o) => o.id === input.orderId);
        if (!order) return { ok: false, error: 'Please select a valid order.' };
        const batch = s.batches.find((b) => b.id === input.batchId);
        if (!batch) return { ok: false, error: 'Please select an accepted batch.' };
        const product = s.products.find((p) => p.id === order.productId);
        if (input.deliveredQty <= 0) return { ok: false, error: 'Delivered quantity must be greater than zero.' };

        const qSummary = getBatchQualitySummary(batch.id, s.inspections, s.dispatches);
        if (qSummary.acceptedQty <= 0) {
          return { ok: false, error: `Batch ${batch.batchId} has 0 accepted castings. Only accepted stock may be dispatched.` };
        }
        if (input.deliveredQty > qSummary.availableToDispatchQty) {
          return {
            ok: false,
            error: `Cannot ship ${input.deliveredQty} pcs. Only ${qSummary.availableToDispatchQty} accepted pcs remain available on batch ${batch.batchId}.`,
          };
        }

        const now = new Date().toISOString();
        const refId = nextRefCode(s.referenceFormats.dispatchPrefix, s.dispatches.map((d) => d.refId));
        const invoiceNumber = nextRefCode(s.referenceFormats.invoicePrefix, s.dispatches.map((d) => d.invoiceNumber));
        const lineTotalInr = roundCurrency(input.deliveredQty * input.sellingRateInr);

        const dispatch: DispatchRecord = {
          id: makeId('dsp'),
          refId,
          challanNo: `DC-${batch.branchId.slice(3).toUpperCase()}-2026-${String(s.dispatches.length + 120)}`,
          orderId: order.id,
          batchId: batch.id,
          customerId: order.customerId,
          productId: order.productId,
          branchId: batch.branchId,
          dispatchDate: input.dispatchDate,
          deliveredQty: input.deliveredQty,
          unitCostEstimateInr: input.unitCostEstimateInr,
          sellingRateInr: input.sellingRateInr,
          discountInr: input.discountInr,
          taxPercent: input.taxPercent,
          lineItems: [
            {
              id: makeId('li'),
              description: product ? `${product.partName} (${product.partCode} · ${product.drawingRevision})` : order.specSnapshot,
              qty: input.deliveredQty,
              unitRateInr: input.sellingRateInr,
              lineTotalInr,
            },
          ],
          invoiceNumber,
          invoiceStatus: input.postImmediately ? 'Posted' : 'Draft',
          paymentStatus: 'Unpaid',
          payments: [],
          transporterNote: input.transporterNote,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => {
          const allDispatches = [dispatch, ...state.dispatches];
          const orderSummary = getOrderDispatchSummary(order, allDispatches);
          const nextOrderStatus: OrderStatus =
            orderSummary.balanceQty === 0 ? 'Dispatched' : 'Partially Dispatched';

          return {
            dispatches: allDispatches,
            orders: state.orders.map((o) =>
              o.id === order.id ? { ...o, status: nextOrderStatus, updatedAt: now } : o
            ),
            activityLog: [
              createActivity(
                state,
                'dispatches',
                input.postImmediately ? 'Dispatch Posted' : 'Draft Dispatch Created',
                dispatch.refId,
                `Allocated ${dispatch.deliveredQty} accepted pcs from ${batch.batchId} to ${order.refId}.`
              ),
              ...state.activityLog,
            ].slice(0, 150),
          };
        });
        return { ok: true, data: dispatch };
      },

      postInvoice: (dispatchId) => {
        const s = get();
        const d = s.dispatches.find((x) => x.id === dispatchId);
        if (!d) return { ok: false, error: 'Dispatch not found.' };
        if (d.invoiceStatus === 'Void') return { ok: false, error: 'Void invoices cannot be re-posted.' };
        set((state) => ({
          dispatches: state.dispatches.map((x) =>
            x.id === dispatchId ? { ...x, invoiceStatus: 'Posted', updatedAt: new Date().toISOString() } : x
          ),
          activityLog: [
            createActivity(state, 'dispatches', 'Invoice Posted', d.invoiceNumber, `Posted invoice for dispatch ${d.refId}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      voidInvoice: (dispatchId, reason) => {
        const s = get();
        const d = s.dispatches.find((x) => x.id === dispatchId);
        if (!d) return { ok: false, error: 'Dispatch not found.' };
        if (d.payments.length > 0) {
          return { ok: false, error: 'Cannot void an invoice with recorded payments. Record a refund note instead.' };
        }
        set((state) => ({
          dispatches: state.dispatches.map((x) =>
            x.id === dispatchId
              ? {
                  ...x,
                  invoiceStatus: 'Void',
                  transporterNote: `${x.transporterNote} | VOID: ${reason || 'Reversed'}`,
                  updatedAt: new Date().toISOString(),
                }
              : x
          ),
          activityLog: [
            createActivity(state, 'dispatches', 'Invoice Voided', d.invoiceNumber, `Voided ${d.invoiceNumber}: ${reason || 'Reversed'}.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      recordPayment: (dispatchId, payment) => {
        const s = get();
        const d = s.dispatches.find((x) => x.id === dispatchId);
        if (!d) return { ok: false, error: 'Dispatch not found.' };
        if (d.invoiceStatus !== 'Posted') {
          return { ok: false, error: 'Post the invoice before recording a payment.' };
        }
        if (payment.amountInr <= 0) {
          return { ok: false, error: 'Payment amount must be greater than zero.' };
        }
        const fin = calcDispatchFinancials(d);
        if (payment.amountInr > fin.outstandingInr + 0.01) {
          return { ok: false, error: `Payment exceeds outstanding balance (₹${fin.outstandingInr}).` };
        }
        const newPayment: DispatchPayment = {
          ...payment,
          id: makeId('pay'),
          recordedBy: ROLE_META[s.activeRole].demoUserName,
        };
        const updatedDispatch: DispatchRecord = {
          ...d,
          payments: [...d.payments, newPayment],
          updatedAt: new Date().toISOString(),
        };
        const updatedFin = calcDispatchFinancials(updatedDispatch);
        updatedDispatch.paymentStatus = updatedFin.outstandingInr <= 0.01 ? 'Paid' : 'Partial';

        set((state) => ({
          dispatches: state.dispatches.map((x) => (x.id === dispatchId ? updatedDispatch : x)),
          activityLog: [
            createActivity(state, 'dispatches', 'Payment Recorded (Demo)', d.invoiceNumber, `Recorded ₹${payment.amountInr} (${payment.mode}).`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      archiveDispatch: (id, archived) => {
        const s = get();
        const d = s.dispatches.find((x) => x.id === id);
        if (!d) return { ok: false, error: 'Dispatch not found.' };
        if (archived && d.invoiceStatus === 'Posted') {
          return { ok: false, error: 'Posted dispatch invoices cannot be archived. Void un-paid invoices if reversal is needed.' };
        }
        set((state) => ({
          dispatches: state.dispatches.map((x) => (x.id === id ? { ...x, archived, updatedAt: new Date().toISOString() } : x)),
          activityLog: [
            createActivity(state, 'dispatches', archived ? 'Dispatch Archived' : 'Dispatch Restored', d.refId, `${archived ? 'Archived' : 'Restored'} draft dispatch.`),
            ...state.activityLog,
          ].slice(0, 150),
        }));
        return { ok: true };
      },

      restoreFromBackup: (data) => {
        if (!data || typeof data !== 'object' || data.schemaVersion !== SCHEMA_VERSION) {
          return { ok: false, error: `Invalid backup file or unsupported schema version (expected v${SCHEMA_VERSION}).` };
        }
        if (!Array.isArray(data.products) || !Array.isArray(data.orders) || !Array.isArray(data.batches)) {
          return { ok: false, error: 'Backup JSON is missing core foundry collections.' };
        }
        set({
          ...data,
          activityLog: [
            createActivity(data, 'settings', 'Backup Restored', 'JSON-BACKUP', 'Restored workspace state from validated JSON backup.'),
            ...(data.activityLog ?? []),
          ].slice(0, 150),
        });
        return { ok: true };
      },

      resetDemoData: () => {
        const fresh = createSeedData();
        set({
          ...fresh,
          activityLog: [
            {
              id: makeId('act'),
              timestamp: new Date().toISOString(),
              actorName: ROLE_META.foundry_manager.demoUserName,
              actorRole: 'foundry_manager',
              module: 'settings',
              action: 'Demo Data Reset',
              entityRef: 'SEED-V1',
              details: 'Workspace restored to default realistic LEO FoundryOS demo dataset.',
            },
            ...fresh.activityLog,
          ],
        });
      },
    }),
    {
      name: 'leo-foundryos-store-v1',
      version: SCHEMA_VERSION,
    }
  )
);
