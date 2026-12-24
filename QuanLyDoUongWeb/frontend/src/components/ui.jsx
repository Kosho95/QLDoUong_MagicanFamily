import React, { useEffect, useRef } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';

export function Card({ className = '', children }) {
  return (
    <div className={`bg-surface border border-line rounded-xl shadow-card ${className}`}>
      {children}
    </div>
  );
}

export function CardHeader({ className = '', children }) {
  return (
    <div className={`px-5 py-4 border-b border-line flex items-center justify-between gap-3 ${className}`}>
      {children}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

const BUTTON_VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-hover border border-transparent',
  secondary: 'bg-surface text-ink hover:bg-subtle border border-line-strong',
  ghost: 'bg-transparent text-ink-secondary hover:bg-subtle border border-transparent',
  danger: 'bg-danger text-white hover:bg-red-800 border border-transparent',
  subtle: 'bg-brand-soft text-brand hover:bg-brand-border/40 border border-brand-border',
};

const BUTTON_SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${BUTTON_SIZES[size] || BUTTON_SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({ className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${className}`}
    >
      {children}
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children, footer }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] bg-surface border border-line rounded-2xl shadow-pop flex flex-col overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-ink truncate">{title}</h3>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-line bg-canvas/70 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function LoadingRows({ rows = 5 }) {
  return (
    <div className="space-y-2.5 p-5" role="status" aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 bg-subtle animate-pulse rounded-lg" />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'Chưa có dữ liệu', description, action }) {
  return (
    <div className="py-12 px-6 text-center" role="status">
      <div className="mx-auto w-11 h-11 rounded-full bg-subtle flex items-center justify-center text-ink-muted">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 text-xs text-ink-muted max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ title = 'Không thể thực hiện', message, code, onRetry, onDismiss }) {
  return (
    <div
      role="alert"
      className="p-4 rounded-xl bg-danger-soft border border-red-200 text-danger flex items-start gap-3"
    >
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold">{title}</p>
          {code && (
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-red-100 text-red-800">
              {code}
            </span>
          )}
        </div>
        <p className="text-xs text-red-800 mt-1 break-words leading-relaxed">{message}</p>
        {(onRetry || onDismiss) && (
          <div className="mt-2.5 flex items-center gap-2">
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Thử lại
              </Button>
            )}
            {onDismiss && (
              <Button variant="ghost" size="sm" onClick={onDismiss}>
                Đóng
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Pagination({ page, totalPages, totalItems, pageSize, onPageChange }) {
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="px-5 py-3 border-t border-line flex items-center justify-between gap-4 flex-wrap text-xs text-ink-muted">
      <span className="tabular-nums">
        Hiển thị <strong className="text-ink">{start}–{end}</strong> trong tổng{' '}
        <strong className="text-ink">{totalItems.toLocaleString('vi-VN')}</strong> bản ghi
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Trước
        </Button>
        <span className="px-2.5 py-1 font-medium text-ink tabular-nums">
          Trang {page} / {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
        >
          Sau
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div>
        <h1 className="text-xl font-bold text-ink tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-ink-muted mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Field({ label, htmlFor, required, hint, children }) {
  return (
    <div>
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-medium text-ink-secondary mb-1">
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="text-[11px] text-ink-muted mt-1">{hint}</p>}
    </div>
  );
}

export const inputClass =
  'w-full px-3 py-2 text-sm bg-surface border border-line-strong rounded-lg text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition-colors';
