import type { ClaimStatus, ItemStatus } from "@/types/findback";

type AnyStatus = ItemStatus | ClaimStatus;

const STATUS_STYLES: Record<
  AnyStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  open: {
    label: "Open",
    badgeClass:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-primary)]",
    dotClass: "bg-[var(--accent-primary)]",
  },
  matched: {
    label: "Matched",
    badgeClass:
      "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
    dotClass: "bg-[var(--accent-primary)]",
  },
  resolved: {
    label: "Resolved",
    badgeClass:
      "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]",
    dotClass: "bg-[var(--accent-secondary)]",
  },
  withdrawn: {
    label: "Withdrawn",
    badgeClass:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[var(--text-secondary)]",
  },
  pending: {
    label: "Pending Review",
    badgeClass:
      "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]",
    dotClass: "bg-[var(--status-warn-dot)]",
  },
  approved: {
    label: "Approved",
    badgeClass:
      "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]",
    dotClass: "bg-[var(--accent-secondary)]",
  },
  rejected: {
    label: "Rejected",
    badgeClass:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    dotClass: "bg-[var(--text-secondary)]",
  },
};

interface StatusBadgeProps {
  status: AnyStatus;
  className?: string;
}

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const config = STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${config.badgeClass} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dotClass}`} />
      {config.label}
    </span>
  );
}
