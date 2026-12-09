import type { LucideIcon } from "lucide-react";
import type { StatMetric } from "@/types/findback";

const ACCENT_STYLES: Record<StatMetric["accent"], { iconWrap: string }> = {
  violet: {
    iconWrap:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-primary)]",
  },
  cyan: {
    iconWrap:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-secondary)]",
  },
  amber: {
    iconWrap:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--status-warn-text)]",
  },
  emerald: {
    iconWrap:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-secondary)]",
  },
};

interface StatCardProps {
  metric: StatMetric;
  icon: LucideIcon;
}

export function StatCard({ metric, icon: Icon }: StatCardProps) {
  const styles = ACCENT_STYLES[metric.accent];

  return (
    <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-4 transition-colors hover:border-[var(--border-hover)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {metric.label}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {metric.value}
          </p>
        </div>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${styles.iconWrap}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </div>
      </div>
      <p className="mt-2 text-xs text-[var(--text-secondary)]">
        {metric.change}
      </p>
    </div>
  );
}
