export type UserRole =
  | 'foundry_manager'
  | 'production_supervisor'
  | 'quality_inspector'
  | 'storekeeper';

export type PermissionModule =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'inventory'
  | 'batches'
  | 'inspections'
  | 'dispatches'
  | 'reports'
  | 'settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  active: boolean;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  gstinDemo: string;
}

export interface StaffMember {
  id: string;
  code: string;
  name: string;
  role: UserRole;
  title: string;
  shift: ShiftName;
  branchId: string;
  phone: string;
  active: boolean;
}

export type ShiftName = 'Shift A (06:00-14:00)' | 'Shift B (14:00-22:00)' | 'Shift C (22:00-06:00)';

export type ProductStatus = 'Active' | 'Revision Pending' | 'Obsolete' | 'Archived';

export interface ProductPattern {
  id: string;
  refId: string; // e.g., PAT-2026-001
  partCode: string;
  partName: string;
  alloyLabel: string; // e.g., SG500/7, FG260, AlSi12 (label only, no process instructions)
  patternId: string; // physical pattern asset code
  drawingRevision: string; // e.g., Rev C
  unitWeightKg: number;
  dimensionsNote: string;
  customerId: string;
  standardRateInr: number;
  status: ProductStatus;
  archived: boolean;
  revisionHistory: Array<{
    revision: string;
    date: string;
    note: string;
    updatedBy: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export type OrderPriority = 'Urgent' | 'High' | 'Normal' | 'Low';

export type OrderStatus =
  | 'Draft'
  | 'Scheduled'
  | 'In Production'
  | 'Quality Hold'
  | 'Ready to Dispatch'
  | 'Partially Dispatched'
  | 'Dispatched'
  | 'Cancelled';

export interface FoundryOrder {
  id: string;
  refId: string; // e.g., ORD-2026-101
  orderNumber: string; // customer PO / order ref
  customerId: string;
  productId: string;
  branchId: string;
  quantity: number;
  unitRateSnapshotInr: number;
  specSnapshot: string; // frozen partCode + rev + alloy at order creation
  dueDate: string; // YYYY-MM-DD
  batchAllocationIds: string[]; // linked ProductionBatch IDs
  priority: OrderPriority;
  status: OrderStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MaterialStatus =
  | 'Available'
  | 'Partially Issued'
  | 'Low Stock'
  | 'Exhausted'
  | 'Quarantined';

export interface MaterialLot {
  id: string;
  refId: string; // e.g., MAT-2026-041
  materialCode: string;
  materialName: string;
  supplierName: string;
  supplierLot: string;
  branchId: string;
  receivedWeightKg: number;
  issuedQtyKg: number;
  returnedQtyKg: number;
  scrapWeightKg: number;
  stockLocation: string; // bin/bay identifier
  unitCostInrPerKg: number;
  reorderLevelKg: number;
  status: MaterialStatus;
  archived: boolean;
  receivedDate: string;
  createdAt: string;
  updatedAt: string;
}

export type MovementType = 'Receipt' | 'Issue to Batch' | 'Return from Batch' | 'Scrap Write-off' | 'Adjustment';

export interface InventoryMovement {
  id: string;
  refId: string;
  materialLotId: string;
  batchId?: string;
  movementType: MovementType;
  weightKg: number; // positive magnitude; direction determined by movementType
  signedDeltaKg: number;
  note: string;
  recordedBy: string;
  timestamp: string;
}

export type BatchStatus =
  | 'Planned'
  | 'In Progress'
  | 'Logged'
  | 'Pending Inspection'
  | 'Released'
  | 'Hold'
  | 'Closed'
  | 'Cancelled';

export interface BatchProduction {
  id: string;
  refId: string; // e.g., BAT-2026-201
  batchId: string; // heat/batch code e.g., H26-201
  orderId: string;
  productId: string;
  branchId: string;
  materialLotId: string;
  recordedMaterialInputKg: number;
  outputQtyPcs: number;
  outputWeightKg: number;
  runnerScrapWeightKg: number;
  downtimeMinutes: number;
  downtimeReason: string;
  operatorId: string;
  shift: ShiftName;
  productionDate: string; // YYYY-MM-DD
  status: BatchStatus;
  observationNote: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DefectCategory =
  | 'None'
  | 'Dimensional Variance'
  | 'Surface Finish'
  | 'Shrinkage Mark'
  | 'Porosity Observed'
  | 'Misrun / Incomplete Fill'
  | 'Flash / Burr'
  | 'Core Shift'
  | 'Other';

export type InspectionDisposition = 'Pending' | 'Released' | 'Partial Release' | 'Hold' | 'Rework' | 'Scrap';

export interface InspectionRecord {
  id: string;
  refId: string; // e.g., INS-2026-301
  batchId: string;
  productId: string;
  branchId: string;
  inspectionDate: string; // YYYY-MM-DD
  sampleCount: number;
  inspectedQty: number;
  defectCategory: DefectCategory;
  acceptedQty: number;
  rejectedQty: number;
  holdQty: number;
  reworkQty: number;
  disposition: InspectionDisposition;
  reviewerId: string;
  observationNote: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus = 'Draft' | 'Posted' | 'Void';
export type PaymentStatus = 'Unpaid' | 'Partial' | 'Paid' | 'Refunded';

export interface DispatchLineItem {
  id: string;
  description: string;
  qty: number;
  unitRateInr: number;
  lineTotalInr: number;
}

export interface DispatchPayment {
  id: string;
  date: string;
  amountInr: number;
  mode: 'NEFT / RTGS (Demo)' | 'Cheque (Demo)' | 'UPI (Demo)' | 'Cash (Demo)';
  reference: string;
  recordedBy: string;
}

export interface DispatchRecord {
  id: string;
  refId: string; // e.g., DSP-2026-401
  challanNo: string;
  orderId: string;
  batchId: string;
  customerId: string;
  productId: string;
  branchId: string;
  dispatchDate: string; // YYYY-MM-DD
  deliveredQty: number;
  unitCostEstimateInr: number;
  sellingRateInr: number;
  discountInr: number;
  taxPercent: number;
  lineItems: DispatchLineItem[];
  invoiceNumber: string;
  invoiceStatus: InvoiceStatus;
  paymentStatus: PaymentStatus;
  payments: DispatchPayment[];
  transporterNote: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  module: PermissionModule;
  action: string;
  entityRef: string;
  details: string;
}

export interface BusinessProfile {
  companyName: string;
  productName: string;
  tagline: string;
  address: string;
  cityStatePin: string;
  phone: string;
  email: string;
  website: string;
  gstinDemo: string;
  cinDemo: string;
  logoUrl: string;
}

export interface ReferenceFormats {
  productPrefix: string;
  orderPrefix: string;
  materialPrefix: string;
  batchPrefix: string;
  inspectionPrefix: string;
  dispatchPrefix: string;
  invoicePrefix: string;
}

export interface PolicySettings {
  defaultTaxPercent: number;
  lowStockThresholdPercent: number;
  defaultCurrency: 'INR';
  dateFormat: 'DD/MM/YYYY' | 'YYYY-MM-DD';
  operatingHours: string;
  holidays: string[];
  enableNotifications: boolean;
  theme: 'light' | 'dark';
  language: 'en-IN' | 'ta-IN (labels beta)';
}

export interface FoundryStateData {
  schemaVersion: number;
  activeRole: UserRole;
  activeBranchId: string | 'all';
  businessProfile: BusinessProfile;
  referenceFormats: ReferenceFormats;
  policies: PolicySettings;
  branches: Branch[];
  customers: Customer[];
  staff: StaffMember[];
  products: ProductPattern[];
  orders: FoundryOrder[];
  materials: MaterialLot[];
  movements: InventoryMovement[];
  batches: BatchProduction[];
  inspections: InspectionRecord[];
  dispatches: DispatchRecord[];
  activityLog: ActivityLogEntry[];
  defectCategories: DefectCategory[];
}

export interface NotificationItem {
  id: string;
  severity: 'warning' | 'danger' | 'info';
  title: string;
  description: string;
  linkTo: string;
  timestamp: string;
}
