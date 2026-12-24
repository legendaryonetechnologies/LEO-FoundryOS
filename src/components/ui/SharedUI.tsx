import React from 'react';
import { Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';

export const PageHeader: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ title, description, actions }) => (
  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <h1 className="text-xl font-semibold tracking-tight text-foundry-ink dark:text-[#EDEBE8]">
        {title}
      </h1>
      {description && (
        <p className="mt-0.5 text-sm text-foundry-muted dark:text-[#9E9791]">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'copper' | 'emerald' | 'rose' | 'amber' | 'stone';
  to?: string;
}> = ({ label, value, sublabel, icon, accent = 'copper', to }) => {
  const accentRing =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
      : accent === 'rose'
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
        : accent === 'amber'
          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
          : accent === 'stone'
            ? 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
            : 'bg-copper-50 text-copper-700 dark:bg-copper-900/40 dark:text-copper-300';

  const content = (
    <div className="ledger-card group flex h-full flex-col justify-between p-4 transition hover:border-copper-300 dark:hover:border-copper-700">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-foundry-muted dark:text-[#9E9791]">
          {label}
        </span>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${accentRing}`}>
          {icon}
        </span>
      </div>
      <div className="mt-3">
        <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-foundry-ink dark:text-[#EDEBE8]">
          {value}
        </div>
        {sublabel && (
          <p className="mt-1 text-xs text-foundry-muted dark:text-[#9E9791]">{sublabel}</p>
        )}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block focus:outline-none focus:ring-2 focus:ring-copper-500/40 rounded-lg">
        {content}
      </Link>
    );
  }
  return content;
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-foundry-canvas text-foundry-muted dark:bg-foundry-graphite-elevated dark:text-[#9E9791]">
      <Inbox className="h-5 w-5" />
    </div>
    <h3 className="mt-3 text-sm font-semibold text-foundry-ink dark:text-[#EDEBE8]">{title}</h3>
    <p className="mt-1 max-w-sm text-xs text-foundry-muted dark:text-[#9E9791]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Field: React.FC<{
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, required, error, hint, children }) => (
  <label className="block">
    <span className="mb-1 flex items-center gap-1 text-xs font-medium text-foundry-ink-secondary dark:text-[#CFC8BC]">
      {label}
      {required && <span className="text-rose-600">*</span>}
    </span>
    {children}
    {error ? (
      <span className="mt-1 block text-xs text-rose-600 dark:text-rose-400">{error}</span>
    ) : hint ? (
      <span className="mt-1 block text-[11px] text-foundry-muted dark:text-[#9E9791]">{hint}</span>
    ) : null}
  </label>
);

export const PaginationBar: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}> = ({ page, pageSize, total, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col items-center justify-between gap-2 border-t border-foundry-border px-4 py-2.5 text-xs text-foundry-muted sm:flex-row dark:border-foundry-graphite-border dark:text-[#9E9791]">
      <span>
        Showing <strong className="font-mono text-foundry-ink dark:text-[#EDEBE8]">{start}–{end}</strong> of{' '}
        <strong className="font-mono text-foundry-ink dark:text-[#EDEBE8]">{total}</strong> records
      </span>
      <div className="flex items-center gap-1.5">
        <button
          className="rounded border border-foundry-border-strong px-2.5 py-1 hover:bg-foundry-canvas disabled:opacity-40 dark:border-foundry-graphite-border dark:hover:bg-foundry-graphite-elevated"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Prev
        </button>
        <span className="px-2 font-mono">
          {page} / {totalPages}
        </span>
        <button
          className="rounded border border-foundry-border-strong px-2.5 py-1 hover:bg-foundry-canvas disabled:opacity-40 dark:border-foundry-graphite-border dark:hover:bg-foundry-graphite-elevated"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
};
