import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthClass =
    size === 'sm'
      ? 'max-w-md'
      : size === 'lg'
        ? 'max-w-3xl'
        : size === 'xl'
          ? 'max-w-5xl'
          : 'max-w-xl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full flex-col rounded-xl border border-foundry-border bg-foundry-surface shadow-ledger-lg dark:border-foundry-graphite-border dark:bg-foundry-graphite ${widthClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-foundry-border px-5 py-3.5 dark:border-foundry-graphite-border">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-base font-semibold text-foundry-ink dark:text-[#EDEBE8]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-foundry-muted dark:text-[#9E9791]">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-foundry-muted transition hover:bg-foundry-canvas hover:text-foundry-ink dark:hover:bg-foundry-graphite-elevated dark:hover:text-[#EDEBE8]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-foundry-border bg-foundry-elevated px-5 py-3 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-foundry-border bg-foundry-surface shadow-ledger-lg dark:border-foundry-graphite-border dark:bg-foundry-graphite">
        <div className="flex items-start justify-between gap-3 border-b border-foundry-border px-5 py-4 dark:border-foundry-graphite-border">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foundry-ink dark:text-[#EDEBE8]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-foundry-muted dark:text-[#9E9791]">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-foundry-muted transition hover:bg-foundry-canvas hover:text-foundry-ink dark:hover:bg-foundry-graphite-elevated"
            aria-label="Close detail drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-foundry-border bg-foundry-elevated px-5 py-3 dark:border-foundry-graphite-border dark:bg-foundry-charcoal/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <button className="ledger-btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          className={danger ? 'ledger-btn-danger' : 'ledger-btn-primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </>
    }
  >
    <p className="text-sm leading-relaxed text-foundry-ink-secondary dark:text-[#CFC8BC]">
      {description}
    </p>
  </Modal>
);
