import { PermissionAction, PermissionModule, UserRole } from '../types/foundry';

export const ROLE_META: Record<UserRole, { label: string; badge: string; description: string; demoUserName: string }> = {
  foundry_manager: {
    label: 'Foundry Manager',
    badge: 'Admin',
    description: 'Full access to all foundry modules, approvals, costing, reports, and settings (demo).',
    demoUserName: 'Karthikeyan Sundaram',
  },
  production_supervisor: {
    label: 'Production Supervisor',
    badge: 'Supervisor',
    description: 'Manages order scheduling, batch production logs, and shift downtime tracking.',
    demoUserName: 'Senthil Murugan',
  },
  quality_inspector: {
    label: 'Quality Inspector',
    badge: 'QA Lead',
    description: 'Records inspections, manages quality holds, rework/scrap dispositions, and rejection Pareto.',
    demoUserName: 'Priya Venkatesh',
  },
  storekeeper: {
    label: 'Storekeeper',
    badge: 'Stores',
    description: 'Manages material lots, batch issues, returns, scrap logs, and dispatch challans.',
    demoUserName: 'Rajeshwaran Nair',
  },
};

export const PERMISSION_MATRIX: Record<
  UserRole,
  Record<PermissionModule, PermissionAction[]>
> = {
  foundry_manager: {
    dashboard: ['view', 'export'],
    products: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    orders: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    inventory: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    batches: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    inspections: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    dispatches: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
  },
  production_supervisor: {
    dashboard: ['view', 'export'],
    products: ['view', 'export'],
    orders: ['view', 'create', 'edit', 'export'],
    inventory: ['view', 'create', 'export'],
    batches: ['view', 'create', 'edit', 'approve', 'export'],
    inspections: ['view', 'export'],
    dispatches: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  quality_inspector: {
    dashboard: ['view'],
    products: ['view'],
    orders: ['view'],
    inventory: ['view'],
    batches: ['view', 'edit'],
    inspections: ['view', 'create', 'edit', 'approve', 'export'],
    dispatches: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  storekeeper: {
    dashboard: ['view'],
    products: ['view'],
    orders: ['view'],
    inventory: ['view', 'create', 'edit', 'approve', 'export'],
    batches: ['view'],
    inspections: ['view'],
    dispatches: ['view', 'create', 'edit', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
};

export function canAccess(role: UserRole, module: PermissionModule, action: PermissionAction): boolean {
  const allowed = PERMISSION_MATRIX[role]?.[module] ?? [];
  return allowed.includes(action);
}
