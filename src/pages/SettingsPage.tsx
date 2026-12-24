import React, { useState } from 'react';
import {
  Save,
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  Building2,
  FileSpreadsheet,
  History,
} from 'lucide-react';
import { useFoundryStore } from '../store/useFoundryStore';
import { PERMISSION_MATRIX, ROLE_META } from '../lib/permissions';
import { FoundryStateData, PermissionModule, UserRole } from '../types/foundry';
import { exportJsonBackup, parseCsvText } from '../lib/exportUtils';
import { formatDateTime } from '../lib/format';
import { Field, PageHeader } from '../components/ui/SharedUI';
import { ConfirmDialog } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';

type Tab = 'profile' | 'roles' | 'policies' | 'data' | 'activity';

const MODULES: PermissionModule[] = [
  'dashboard',
  'products',
  'orders',
  'inventory',
  'batches',
  'inspections',
  'dispatches',
  'reports',
  'settings',
];

export const SettingsPage: React.FC = () => {
  const toast = useToast();
  const state = useFoundryStore();
  const {
    activeRole,
    setActiveRole,
    businessProfile,
    updateBusinessProfile,
    referenceFormats,
    updateReferenceFormats,
    policies,
    updatePolicies,
    branches,
    addBranch,
    activityLog,
    restoreFromBackup,
    resetDemoData,
    createProduct,
    customers,
  } = state;

  const [tab, setTab] = useState<Tab>('profile');
  const [profileForm, setProfileForm] = useState(businessProfile);
  const [formatForm, setFormatForm] = useState(referenceFormats);
  const [policyForm, setPolicyForm] = useState(policies);
  const [branchForm, setBranchForm] = useState({ code: '', name: '', city: '', state: 'Tamil Nadu', address: '', phone: '' });
  const [resetConfirm, setResetConfirm] = useState(false);
  const [csvPreview, setCsvPreview] = useState<{ headers: string[]; rows: Record<string, string>[] } | null>(null);

  const handleBackupDownload = () => {
    const snapshot: FoundryStateData = {
      schemaVersion: state.schemaVersion,
      activeRole: state.activeRole,
      activeBranchId: state.activeBranchId,
      businessProfile: state.businessProfile,
      referenceFormats: state.referenceFormats,
      policies: state.policies,
      branches: state.branches,
      customers: state.customers,
      staff: state.staff,
      products: state.products,
      orders: state.orders,
      materials: state.materials,
      movements: state.movements,
      batches: state.batches,
      inspections: state.inspections,
      dispatches: state.dispatches,
      activityLog: state.activityLog,
      defectCategories: state.defectCategories,
    };
    exportJsonBackup(snapshot);
    toast.success('Backup exported', 'Downloaded validated JSON workspace backup.');
  };

  const handleBackupRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FoundryStateData;
        const r = restoreFromBackup(parsed);
        if (!r.ok) return toast.error('Restore failed', r.error);
        toast.success('Backup restored', 'Workspace state loaded from JSON.');
      } catch {
        toast.error('Invalid JSON', 'Could not parse backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvText(String(reader.result));
      if (parsed.headers.length === 0) return toast.error('Empty CSV', 'No headers found.');
      setCsvPreview(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCsvImportProducts = () => {
    if (!csvPreview) return;
    let added = 0;
    let skipped = 0;
    for (const row of csvPreview.rows) {
      const partCode = row.PartCode || row.partCode || '';
      const partName = row.PartName || row.partName || partCode;
      const patternId = row.PatternID || row.patternId || `PTN-${Math.floor(100 + Math.random() * 899)}`;
      if (!partCode) {
        skipped++;
        continue;
      }
      const r = createProduct({
        partCode,
        partName,
        alloyLabel: row.AlloyLabel || row.alloyLabel || 'FG260 (Grey Iron)',
        patternId,
        drawingRevision: row.DrawingRevision || row.drawingRevision || 'Rev A',
        unitWeightKg: Number(row.UnitWeightKg || row.unitWeightKg || 5),
        dimensionsNote: row.DimensionsNote || row.dimensionsNote || 'Imported via CSV',
        customerId: customers[0]?.id ?? '',
        standardRateInr: Number(row.StandardRateINR || row.standardRateInr || 1000),
        status: 'Active',
      });
      if (r.ok) added++;
      else skipped++;
    }
    toast.success('CSV Import complete', `Added ${added} product(s), skipped ${skipped}.`);
    setCsvPreview(null);
  };

  return (
    <div>
      <PageHeader
        title="Settings & Administration"
        description="Business profile, demo roles & permissions matrix, policies, CSV import, JSON backup/restore, and audit history."
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {([
          ['profile', 'Business Profile & Branches'],
          ['roles', 'Roles & Permissions (Demo)'],
          ['policies', 'Formats, Tax & Theme'],
          ['data', 'Import, Backup & Reset'],
          ['activity', `Activity Log (${activityLog.length})`],
        ] as Array<[Tab, string]>).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition ${
              tab === k
                ? 'bg-copper-600 text-white'
                : 'border border-foundry-border-strong bg-white text-foundry-ink-secondary hover:bg-foundry-elevated dark:border-foundry-graphite-border dark:bg-foundry-graphite dark:text-stone-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="ledger-card p-5 lg:col-span-7">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-copper-600" />
              Business Profile (used on printouts)
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Company Name">
                <input className="ledger-input" value={profileForm.companyName} onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })} />
              </Field>
              <Field label="Tagline">
                <input className="ledger-input" value={profileForm.tagline} onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })} />
              </Field>
              <Field label="Address">
                <input className="ledger-input" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
              </Field>
              <Field label="City / State / PIN">
                <input className="ledger-input" value={profileForm.cityStatePin} onChange={(e) => setProfileForm({ ...profileForm, cityStatePin: e.target.value })} />
              </Field>
              <Field label="Phone">
                <input className="ledger-input font-mono" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
              </Field>
              <Field label="Email">
                <input className="ledger-input" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} />
              </Field>
              <Field label="GSTIN (Demo Label)">
                <input className="ledger-input font-mono" value={profileForm.gstinDemo} onChange={(e) => setProfileForm({ ...profileForm, gstinDemo: e.target.value })} />
              </Field>
              <Field label="Website">
                <input className="ledger-input" value={profileForm.website} onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })} />
              </Field>
            </div>
            <button
              onClick={() => {
                updateBusinessProfile(profileForm);
                toast.success('Profile saved', 'Printable invoices and reports updated.');
              }}
              className="ledger-btn-primary mt-4 text-xs"
            >
              <Save className="h-3.5 w-3.5" /> Save Business Profile
            </button>
          </div>

          <div className="ledger-card p-5 lg:col-span-5">
            <h2 className="mb-3 text-sm font-semibold">Foundry Branches / Units ({branches.length})</h2>
            <ul className="mb-4 space-y-2">
              {branches.map((b) => (
                <li key={b.id} className="rounded-md border border-foundry-border p-2.5 text-xs dark:border-foundry-graphite-border">
                  <div className="flex justify-between font-semibold">
                    <span>{b.name}</span>
                    <span className="font-mono text-copper-700 dark:text-copper-400">{b.code}</span>
                  </div>
                  <div className="mt-0.5 text-foundry-muted">{b.city}, {b.state} · {b.phone}</div>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-foundry-border pt-3 dark:border-foundry-graphite-border">
              <div className="text-xs font-semibold">Add Branch</div>
              <div className="grid grid-cols-2 gap-2">
                <input className="ledger-input py-1.5 font-mono text-xs" placeholder="Code (e.g. MDU-04)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} />
                <input className="ledger-input py-1.5 text-xs" placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} />
              </div>
              <input className="ledger-input py-1.5 text-xs" placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
              <button
                onClick={() => {
                  const r = addBranch({ ...branchForm, active: true });
                  if (!r.ok) return toast.error('Branch error', r.error);
                  setBranchForm({ code: '', name: '', city: '', state: 'Tamil Nadu', address: '', phone: '' });
                  toast.success('Branch added', r.data?.name);
                }}
                className="ledger-btn-secondary w-full py-1.5 text-xs"
              >
                Add Branch
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="ledger-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <span className="flex items-center gap-2 font-medium">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Frontend demo controls only: role switching and permissions are simulated client-side for demonstration and are not production-grade security.
            </span>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(ROLE_META) as UserRole[]).map((rk) => {
              const info = ROLE_META[rk];
              const isSelected = rk === activeRole;
              return (
                <button
                  key={rk}
                  onClick={() => {
                    setActiveRole(rk);
                    toast.info('Demo role switched', info.label);
                  }}
                  className={`rounded-lg border p-3 text-left transition ${
                    isSelected
                      ? 'border-copper-600 bg-copper-50 dark:border-copper-500 dark:bg-copper-900/30'
                      : 'border-foundry-border hover:border-copper-300 dark:border-foundry-graphite-border'
                  }`}
                >
                  <div className="text-xs font-semibold">{info.label}</div>
                  <div className="mt-0.5 text-[11px] text-foundry-muted">{info.demoUserName}</div>
                  <div className="mt-1.5 text-[10px] text-foundry-muted">{info.description}</div>
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Module</th>
                  {(Object.keys(ROLE_META) as UserRole[]).map((rk) => (
                    <th key={rk} className="ledger-th">{ROLE_META[rk].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {MODULES.map((mod) => (
                  <tr key={mod}>
                    <td className="ledger-td font-medium capitalize">{mod}</td>
                    {(Object.keys(ROLE_META) as UserRole[]).map((rk) => (
                      <td key={rk} className="ledger-td font-mono text-[11px] text-foundry-muted">
                        {PERMISSION_MATRIX[rk][mod].join(', ')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="ledger-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Reference Number Prefixes</h2>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(formatForm).map(([k, v]) => (
                <Field key={k} label={k}>
                  <input
                    className="ledger-input font-mono uppercase"
                    value={v}
                    onChange={(e) => setFormatForm({ ...formatForm, [k]: e.target.value.toUpperCase() })}
                  />
                </Field>
              ))}
            </div>
            <button
              onClick={() => {
                updateReferenceFormats(formatForm);
                toast.success('Prefixes saved');
              }}
              className="ledger-btn-primary mt-4 text-xs"
            >
              <Save className="h-3.5 w-3.5" /> Save Formats
            </button>
          </div>

          <div className="ledger-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Operational, Tax & Display Policies (Demo Config)</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Default GST % (demo only)">
                <input
                  type="number"
                  min={0}
                  max={28}
                  className="ledger-input font-mono"
                  value={policyForm.defaultTaxPercent}
                  onChange={(e) => setPolicyForm({ ...policyForm, defaultTaxPercent: Number(e.target.value) })}
                />
              </Field>
              <Field label="Date Format">
                <select
                  className="ledger-input font-mono"
                  value={policyForm.dateFormat}
                  onChange={(e) => setPolicyForm({ ...policyForm, dateFormat: e.target.value as 'DD/MM/YYYY' | 'YYYY-MM-DD' })}
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY (Indian)</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
                </select>
              </Field>
              <Field label="Theme">
                <select
                  className="ledger-input"
                  value={policyForm.theme}
                  onChange={(e) => setPolicyForm({ ...policyForm, theme: e.target.value as 'light' | 'dark' })}
                >
                  <option value="light">Light (Copper & Warm Grey)</option>
                  <option value="dark">Dark (Charcoal & Copper)</option>
                </select>
              </Field>
              <Field label="Language Preference">
                <select
                  className="ledger-input"
                  value={policyForm.language}
                  onChange={(e) => setPolicyForm({ ...policyForm, language: e.target.value as any })}
                >
                  <option value="en-IN">English (India · ₹)</option>
                  <option value="ta-IN (labels beta)">Tamil Nadu Region (EN labels)</option>
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Operating Hours">
                  <input
                    className="ledger-input"
                    value={policyForm.operatingHours}
                    onChange={(e) => setPolicyForm({ ...policyForm, operatingHours: e.target.value })}
                  />
                </Field>
              </div>
            </div>
            <button
              onClick={() => {
                updatePolicies(policyForm);
                toast.success('Policies saved');
              }}
              className="ledger-btn-primary mt-4 text-xs"
            >
              <Save className="h-3.5 w-3.5" /> Save Policies
            </button>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="ledger-card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-copper-600" />
              CSV Product Import (with preview)
            </h2>
            <p className="text-xs text-foundry-muted">
              Upload a CSV with headers like <span className="font-mono">PartCode, PartName, AlloyLabel, PatternID, DrawingRevision, UnitWeightKg</span>.
            </p>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="block w-full text-xs" />
            {csvPreview && (
              <div className="space-y-2 rounded-md border border-foundry-border bg-foundry-elevated p-3 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
                <div className="text-xs font-semibold">Preview: {csvPreview.rows.length} rows detected</div>
                <div className="max-h-40 overflow-auto text-[11px] font-mono">
                  {csvPreview.rows.slice(0, 5).map((r, idx) => (
                    <div key={idx} className="truncate border-b border-foundry-border py-1 dark:border-foundry-graphite-border">
                      {JSON.stringify(r)}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button onClick={handleCsvImportProducts} className="ledger-btn-primary text-xs">
                    Import to Products Catalogue
                  </button>
                  <button onClick={() => setCsvPreview(null)} className="ledger-btn-secondary text-xs">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="ledger-card space-y-4 p-5">
            <h2 className="text-sm font-semibold">JSON Backup, Restore & Demo Reset</h2>
            <p className="text-xs text-foundry-muted">
              All records persist locally in browser LocalStorage (schema v{state.schemaVersion}).
            </p>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleBackupDownload} className="ledger-btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </button>
              <label className="ledger-btn-secondary cursor-pointer text-xs">
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
                <input type="file" accept="application/json" onChange={handleBackupRestore} className="hidden" />
              </label>
            </div>
            <div className="border-t border-foundry-border pt-4 dark:border-foundry-graphite-border">
              <div className="mb-2 text-xs font-semibold text-rose-700 dark:text-rose-400">Danger Zone</div>
              <button onClick={() => setResetConfirm(true)} className="ledger-btn-danger text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data to Initial Seed
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="ledger-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-foundry-border px-4 py-3 text-sm font-semibold dark:border-foundry-graphite-border">
            <History className="h-4 w-4 text-copper-600" />
            Append-Only Activity History ({activityLog.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-foundry-elevated dark:bg-foundry-charcoal/60">
                <tr>
                  <th className="ledger-th">Timestamp</th>
                  <th className="ledger-th">Actor</th>
                  <th className="ledger-th">Module</th>
                  <th className="ledger-th">Action</th>
                  <th className="ledger-th">Ref</th>
                  <th className="ledger-th">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foundry-border dark:divide-foundry-graphite-border">
                {activityLog.map((a) => (
                  <tr key={a.id}>
                    <td className="ledger-td whitespace-nowrap font-mono text-xs text-foundry-muted">
                      {formatDateTime(a.timestamp, policies.dateFormat)}
                    </td>
                    <td className="ledger-td text-xs font-medium">{a.actorName}</td>
                    <td className="ledger-td text-xs capitalize text-foundry-muted">{a.module}</td>
                    <td className="ledger-td text-xs font-semibold">{a.action}</td>
                    <td className="ledger-td font-mono text-xs text-copper-700 dark:text-copper-400">{a.entityRef}</td>
                    <td className="ledger-td text-xs text-foundry-muted">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirm}
        onClose={() => setResetConfirm(false)}
        onConfirm={() => {
          resetDemoData();
          toast.info('Demo data reset', 'Restored initial realistic foundry dataset.');
        }}
        title="Reset LEO FoundryOS Demo Data?"
        description="This replaces all local browser edits with the original seeded foundry dataset. Consider exporting a JSON backup first."
        confirmLabel="Reset Demo Data"
        danger
      />
    </div>
  );
};
