import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  ClipboardList,
  Warehouse,
  Flame,
  ShieldAlert,
  Truck,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Building2,
  UserCheck,
  AlertTriangle,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useFoundryStore } from '../../store/useFoundryStore';
import { BrandLogo } from '../ui/BrandLogo';
import { ROLE_META, canAccess } from '../../lib/permissions';
import { NotificationItem, PermissionModule, UserRole } from '../../types/foundry';
import { deriveMaterialStatus } from '../../lib/calculations';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    module: PermissionModule;
    icon: React.FC<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Foundry Operations',
    items: [
      { to: '/products', label: 'Products & Patterns', module: 'products', icon: Layers },
      { to: '/orders', label: 'Orders & Scheduling', module: 'orders', icon: ClipboardList },
      { to: '/inventory', label: 'Material Inventory', module: 'inventory', icon: Warehouse },
      { to: '/batches', label: 'Batch Production', module: 'batches', icon: Flame },
    ],
  },
  {
    label: 'Quality & Dispatch',
    items: [
      { to: '/inspections', label: 'Inspection & Rejection', module: 'inspections', icon: ShieldAlert },
      { to: '/dispatches', label: 'Dispatch & Costing', module: 'dispatches', icon: Truck },
    ],
  },
  {
    label: 'Intelligence & System',
    items: [
      { to: '/reports', label: 'Reports & Analytics', module: 'reports', icon: BarChart3 },
      { to: '/settings', label: 'Settings', module: 'settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/products': 'Products & Patterns',
  '/orders': 'Orders & Scheduling',
  '/inventory': 'Material Inventory',
  '/batches': 'Batch Production',
  '/inspections': 'Inspection & Rejection',
  '/dispatches': 'Dispatch & Costing',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    activeRole,
    setActiveRole,
    activeBranchId,
    setActiveBranchId,
    branches,
    businessProfile,
    policies,
    toggleTheme,
    products,
    orders,
    materials,
    batches,
    inspections,
    dispatches,
  } = useFoundryStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Overview: true,
    'Foundry Operations': true,
    'Quality & Dispatch': true,
    'Intelligence & System': true,
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (policies.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [policies.theme]);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Ctrl+K shortcut for global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const notifications: NotificationItem[] = useMemo(() => {
    const list: NotificationItem[] = [];
    const today = new Date().toISOString().slice(0, 10);

    for (const o of orders) {
      if (!o.archived && !['Dispatched', 'Cancelled'].includes(o.status) && o.dueDate < today) {
        list.push({
          id: `due-${o.id}`,
          severity: 'danger',
          title: `Overdue order ${o.refId}`,
          description: `${o.orderNumber} was due ${o.dueDate} (${o.status}).`,
          linkTo: '/orders',
          timestamp: o.updatedAt,
        });
      }
    }
    for (const i of inspections) {
      if (!i.archived && i.disposition === 'Hold') {
        list.push({
          id: `hold-${i.id}`,
          severity: 'warning',
          title: `Quality hold ${i.refId}`,
          description: `${i.holdQty} pcs on hold · ${i.defectCategory}`,
          linkTo: '/inspections',
          timestamp: i.updatedAt,
        });
      }
    }
    for (const m of materials) {
      if (!m.archived && deriveMaterialStatus(m) === 'Low Stock') {
        list.push({
          id: `low-${m.id}`,
          severity: 'warning',
          title: `Low stock ${m.materialCode}`,
          description: `Lot ${m.supplierLot} is at or below reorder level.`,
          linkTo: '/inventory',
          timestamp: m.updatedAt,
        });
      }
    }
    return list.slice(0, 8);
  }, [orders, inspections, materials]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: Array<{ type: string; ref: string; title: string; sub: string; to: string }> = [];

    products
      .filter((p) => !p.archived && `${p.refId} ${p.partCode} ${p.partName} ${p.patternId} ${p.alloyLabel}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((p) =>
        hits.push({ type: 'Product', ref: p.refId, title: `${p.partCode} — ${p.partName}`, sub: `${p.patternId} · ${p.drawingRevision}`, to: '/products' })
      );
    orders
      .filter((o) => !o.archived && `${o.refId} ${o.orderNumber} ${o.specSnapshot}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((o) =>
        hits.push({ type: 'Order', ref: o.refId, title: o.orderNumber, sub: `${o.quantity} pcs · ${o.status}`, to: '/orders' })
      );
    materials
      .filter((m) => !m.archived && `${m.refId} ${m.materialCode} ${m.materialName} ${m.supplierLot}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((m) =>
        hits.push({ type: 'Material', ref: m.refId, title: `${m.materialCode} — ${m.materialName}`, sub: `Lot ${m.supplierLot} · ${m.stockLocation}`, to: '/inventory' })
      );
    batches
      .filter((b) => !b.archived && `${b.refId} ${b.batchId} ${b.shift}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((b) =>
        hits.push({ type: 'Batch', ref: b.refId, title: `Batch ${b.batchId}`, sub: `${b.outputQtyPcs} pcs · ${b.status}`, to: '/batches' })
      );
    inspections
      .filter((i) => !i.archived && `${i.refId} ${i.defectCategory} ${i.disposition}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((i) =>
        hits.push({ type: 'Inspection', ref: i.refId, title: `${i.disposition} (${i.defectCategory})`, sub: `Acc ${i.acceptedQty} / Rej ${i.rejectedQty}`, to: '/inspections' })
      );
    dispatches
      .filter((d) => !d.archived && `${d.refId} ${d.invoiceNumber} ${d.challanNo}`.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((d) =>
        hits.push({ type: 'Dispatch', ref: d.refId, title: d.invoiceNumber, sub: `${d.challanNo} · ${d.deliveredQty} pcs`, to: '/dispatches' })
      );
    return hits.slice(0, 14);
  }, [searchQuery, products, orders, materials, batches, inspections, dispatches]);

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'LEO FoundryOS';
  const roleInfo = ROLE_META[activeRole];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#1F1C1A] text-[#E6E2DC]">
      {/* Brand header */}
      <div className={`flex h-16 items-center gap-2.5 border-b border-white/10 px-4 ${collapsed && !isMobile ? 'justify-center px-2' : ''}`}>
        <BrandLogo logoUrl={businessProfile.logoUrl} size="sm" />
        {(!collapsed || isMobile) && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-tight text-white">
              LEO FoundryOS
            </div>
            <div className="truncate text-[10px] uppercase tracking-wider text-copper-300/90">
              Industrial Edition
            </div>
          </div>
        )}
        {isMobile && (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-stone-400 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => canAccess(activeRole, item.module, 'view'));
          if (visibleItems.length === 0) return null;
          const isOpen = openGroups[group.label] ?? true;

          return (
            <div key={group.label} className="mb-3">
              {(!collapsed || isMobile) && (
                <button
                  onClick={() => setOpenGroups((prev) => ({ ...prev, [group.label]: !isOpen }))}
                  className="mb-1 flex w-full items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400 hover:text-stone-200"
                >
                  <span>{group.label}</span>
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
              )}
              {(isOpen || (collapsed && !isMobile)) && (
                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/'}
                          title={collapsed && !isMobile ? item.label : undefined}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition ${
                              isActive
                                ? 'bg-copper-600 text-white shadow-sm'
                                : 'text-stone-300 hover:bg-white/10 hover:text-white'
                            } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer branding + collapse button */}
      <div className="border-t border-white/10 px-3 py-3">
        {(!collapsed || isMobile) && (
          <div className="mb-2.5 rounded-md bg-white/5 px-2.5 py-2 text-[11px] leading-snug text-stone-400">
            <div className="font-medium text-stone-200">Powered by Legendary One</div>
            <div className="mt-0.5 text-[10px] opacity-80">Demo data stored locally in browser</div>
          </div>
        )}
        {!isMobile && (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-white/10 py-1.5 text-xs text-stone-300 transition hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-foundry-canvas dark:bg-foundry-charcoal">
      {/* Desktop sidebar */}
      <aside
        className={`no-print hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 shadow-2xl">{renderSidebarContent(true)}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top app header */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-foundry-border bg-foundry-surface px-4 dark:border-foundry-graphite-border dark:bg-foundry-graphite">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-foundry-ink-secondary hover:bg-foundry-canvas lg:hidden dark:text-stone-300 dark:hover:bg-foundry-graphite-elevated"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-foundry-muted dark:text-[#9E9791]">
                <Link to="/" className="hover:text-copper-600 dark:hover:text-copper-400">
                  LEO FoundryOS
                </Link>
                <span>/</span>
                <span className="truncate font-medium text-foundry-ink-secondary dark:text-[#CFC8BC]">
                  {currentTitle}
                </span>
              </div>
              <div className="hidden items-center gap-2 text-xs text-foundry-muted sm:flex dark:text-[#9E9791]">
                <Building2 className="h-3.5 w-3.5" />
                <select
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="bg-transparent font-medium text-foundry-ink focus:outline-none dark:text-[#EDEBE8]"
                  aria-label="Filter active plant or branch"
                >
                  <option value="all" className="dark:bg-foundry-graphite">All Plants (3 Units)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="dark:bg-foundry-graphite">
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-md border border-foundry-border-strong bg-foundry-elevated px-2.5 py-1.5 text-xs text-foundry-muted transition hover:border-copper-400 hover:text-foundry-ink dark:border-foundry-graphite-border dark:bg-foundry-charcoal dark:text-[#9E9791] dark:hover:text-[#EDEBE8]"
              aria-label="Global search"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search batches, orders, lots…</span>
              <kbd className="hidden rounded border border-foundry-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-foundry-muted md:inline dark:border-foundry-graphite-border dark:bg-foundry-graphite">
                Ctrl K
              </kbd>
            </button>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="rounded-md border border-foundry-border-strong p-2 text-foundry-ink-secondary transition hover:bg-foundry-elevated dark:border-foundry-graphite-border dark:text-stone-300 dark:hover:bg-foundry-graphite-elevated"
              aria-label="Toggle light and dark theme"
              title={`Switch to ${policies.theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {policies.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-md border border-foundry-border-strong p-2 text-foundry-ink-secondary transition hover:bg-foundry-elevated dark:border-foundry-graphite-border dark:text-stone-300 dark:hover:bg-foundry-graphite-elevated"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-copper-600 px-1 font-mono text-[10px] font-semibold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-foundry-border bg-foundry-surface shadow-ledger-lg dark:border-foundry-graphite-border dark:bg-foundry-graphite">
                  <div className="flex items-center justify-between border-b border-foundry-border px-3.5 py-2.5 dark:border-foundry-graphite-border">
                    <span className="text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                      Actionable Alerts ({notifications.length})
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-foundry-muted hover:text-foundry-ink"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 divide-y divide-foundry-border overflow-y-auto dark:divide-foundry-graphite-border">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-foundry-muted">
                        No pending holds, overdue orders, or low-stock alerts.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.linkTo);
                          }}
                          className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-foundry-elevated dark:hover:bg-foundry-graphite-elevated"
                        >
                          {n.severity === 'danger' ? (
                            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                              {n.title}
                            </div>
                            <div className="text-[11px] text-foundry-muted dark:text-[#9E9791]">
                              {n.description}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-md border border-foundry-border-strong bg-foundry-elevated px-2.5 py-1.5 text-left transition hover:border-copper-400 dark:border-foundry-graphite-border dark:bg-foundry-charcoal"
                aria-label="User profile and role switcher"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-copper-600 text-[11px] font-semibold text-white">
                  {roleInfo.demoUserName
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="hidden min-w-0 sm:block">
                  <div className="truncate text-xs font-semibold leading-none text-foundry-ink dark:text-[#EDEBE8]">
                    {roleInfo.label}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] leading-none text-foundry-muted dark:text-[#9E9791]">
                    Demo · {roleInfo.badge}
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-foundry-muted" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 z-40 mt-2 w-72 rounded-lg border border-foundry-border bg-foundry-surface p-2 shadow-ledger-lg dark:border-foundry-graphite-border dark:bg-foundry-graphite">
                  <div className="border-b border-foundry-border px-2.5 py-2 dark:border-foundry-graphite-border">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                      <ShieldCheck className="h-3.5 w-3.5 text-copper-600" />
                      Switch Demo Role
                    </div>
                    <p className="mt-0.5 text-[10px] text-foundry-muted dark:text-[#9E9791]">
                      Frontend demo controls only — not production security.
                    </p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {(Object.keys(ROLE_META) as UserRole[]).map((roleKey) => {
                      const info = ROLE_META[roleKey];
                      const active = roleKey === activeRole;
                      return (
                        <button
                          key={roleKey}
                          onClick={() => {
                            setActiveRole(roleKey);
                            setProfileOpen(false);
                          }}
                          className={`flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left transition ${
                            active
                              ? 'bg-copper-50 text-copper-900 dark:bg-copper-900/30 dark:text-copper-100'
                              : 'hover:bg-foundry-elevated dark:hover:bg-foundry-graphite-elevated'
                          }`}
                        >
                          <UserCheck className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${active ? 'text-copper-600' : 'text-foundry-muted'}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">{info.label}</div>
                            <div className="text-[10px] text-foundry-muted dark:text-[#9E9791]">
                              {info.demoUserName}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1 border-t border-foundry-border pt-1 dark:border-foundry-graphite-border">
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-foundry-ink-secondary hover:bg-foundry-elevated dark:text-stone-300 dark:hover:bg-foundry-graphite-elevated"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Permissions Matrix & Settings
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main scrollable page workspace */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <Outlet />
        </main>
      </div>

      {/* Global Search Dialog */}
      {searchOpen && (
        <div
          className="no-print fixed inset-0 z-[70] flex items-start justify-center bg-black/50 p-4 pt-20 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-foundry-border bg-foundry-surface shadow-ledger-lg dark:border-foundry-graphite-border dark:bg-foundry-graphite">
            <div className="flex items-center gap-2.5 border-b border-foundry-border px-4 py-3 dark:border-foundry-graphite-border">
              <Search className="h-4 w-4 text-foundry-muted" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search part codes, orders, batches, lots, inspections, invoices…"
                className="w-full bg-transparent text-sm text-foundry-ink placeholder:text-foundry-muted focus:outline-none dark:text-[#EDEBE8]"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="rounded px-1.5 py-0.5 text-[11px] text-foundry-muted hover:bg-foundry-canvas dark:hover:bg-foundry-graphite-elevated"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {!searchQuery.trim() ? (
                <div className="px-3 py-6 text-center text-xs text-foundry-muted">
                  Type a reference code (e.g. <span className="font-mono">H26-204</span>, <span className="font-mono">ORD-2026</span>, <span className="font-mono">KPS-PH</span>) to jump directly to the module.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-foundry-muted">
                  No matching records found for “{searchQuery}”.
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {searchResults.map((hit) => (
                    <li key={`${hit.type}-${hit.ref}`}>
                      <button
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          navigate(hit.to);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition hover:bg-foundry-elevated dark:hover:bg-foundry-graphite-elevated"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-foundry-ink dark:text-[#EDEBE8]">
                            {hit.title}
                          </div>
                          <div className="truncate text-[11px] text-foundry-muted dark:text-[#9E9791]">
                            {hit.sub}
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-foundry-canvas px-2 py-0.5 font-mono text-[10px] font-medium text-foundry-ink-secondary dark:bg-foundry-charcoal dark:text-stone-300">
                          {hit.type} · {hit.ref}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
