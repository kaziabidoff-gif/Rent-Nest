"use client";

import type { Pagination } from "../../../shared/api/client";

/** Small building blocks shared by every admin screen. */

export function StatusBadge({ value }: { value: string }) {
  return (
    <span className={`admin-badge admin-badge-${value.toLowerCase()}`}>
      {value.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}

export function PageHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="admin-page-head">
      <div>
        <div className="admin-eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
      </div>
      {children && <div className="admin-page-actions">{children}</div>}
    </header>
  );
}

export function LoadState({
  loading,
  error,
  empty,
  emptyText,
  onRetry,
  children,
}: {
  loading: boolean;
  error?: string;
  empty?: boolean;
  emptyText?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (loading)
    return (
      <p className="admin-state" role="status">
        Loading…
      </p>
    );
  if (error) {
    return (
      <div className="admin-alert" role="alert">
        <span>{error}</span>
        {onRetry && (
          <button type="button" className="admin-link-button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }
  if (empty) return <p className="admin-state">{emptyText ?? "Nothing here right now."}</p>;
  return <>{children}</>;
}

export function Feedback({ error, notice }: { error?: string | null; notice?: string | null }) {
  if (error)
    return (
      <p className="admin-alert" role="alert">
        {error}
      </p>
    );
  if (notice)
    return (
      <p className="admin-notice" role="status">
        {notice}
      </p>
    );
  return null;
}

export function Pager({
  pagination,
  onPage,
}: {
  pagination?: Pagination;
  onPage: (page: number) => void;
}) {
  if (!pagination || pagination.totalPages <= 1) return null;
  return (
    <nav className="admin-pager" aria-label="Pages">
      <button
        type="button"
        className="button secondary"
        disabled={pagination.page <= 1}
        onClick={() => onPage(pagination.page - 1)}
      >
        Previous
      </button>
      <span>
        Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
      </span>
      <button
        type="button"
        className="button secondary"
        disabled={pagination.page >= pagination.totalPages}
        onClick={() => onPage(pagination.page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

/** Segmented filter control used for status filters. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="admin-segmented" role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          className={value === option ? "is-active" : ""}
          onClick={() => onChange(option)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
