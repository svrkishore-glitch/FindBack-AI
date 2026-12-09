import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Package,
  ShieldCheck,
} from "lucide-react";
import type { MatchCandidate } from "@/types/findback";

interface MatchCardProps {
  match: MatchCandidate;
  compact?: boolean;
}

export function MatchCard({ match, compact = false }: MatchCardProps) {
  return (
    <article className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)]">
      {/* Header with deterministic match score */}
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-[var(--text-primary)]">
              Suggested Match
            </h3>
            <span className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {match.mode === "ai_assisted"
                ? "AI-Assisted Match"
                : "Deterministic Fallback"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {match.visualSimilarityNote}
          </p>
        </div>

        <div className="flex items-center gap-3 sm:min-w-[210px]">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Match score</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {match.score}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)]"
                style={{ width: `${match.score}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-side Lost vs Found comparison */}
      <div className="grid divide-y divide-[var(--border-default)] md:grid-cols-2 md:divide-x md:divide-y-0">
        {/* Lost item */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[var(--accent-primary)]">
              Lost Item
            </span>
            <Link
              href={`/items/${match.lostItem.id}`}
              className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
            >
              View report
            </Link>
          </div>

          <div className="mt-3 flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-primary)]">
              <Package className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {match.lostItem.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {match.lostItem.category}
              </p>
            </div>
          </div>

          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {match.lostItem.description}
          </p>

          <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>{match.lostItem.location}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>
                {new Date(match.lostItem.incident_at).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Found item */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[var(--accent-secondary)]">
              Found Item
            </span>
            <Link
              href={`/items/${match.foundItem.id}`}
              className="text-[11px] font-medium text-[var(--accent-secondary)] hover:underline"
            >
              View &amp; claim
            </Link>
          </div>

          <div className="mt-3 flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--accent-secondary)]">
              <Package className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {match.foundItem.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {match.foundItem.category}
              </p>
            </div>
          </div>

          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {match.foundItem.description}
          </p>

          <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>{match.foundItem.location}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>
                {new Date(match.foundItem.incident_at).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Match Breakdown & Explanation */}
      <div className="border-t border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:px-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] p-2.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Category (25% · {match.evidence.categoryScore}%)
            </p>
            <p className="mt-1 text-xs text-[var(--text-primary)]">
              {match.evidence.categoryReason}
            </p>
          </div>
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] p-2.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Description (35% · {match.evidence.descriptionScore}%)
            </p>
            <p className="mt-1 text-xs text-[var(--text-primary)]">
              {match.evidence.descriptionReason}
            </p>
          </div>
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] p-2.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Location (20% · {match.evidence.locationScore}%)
            </p>
            <p className="mt-1 text-xs text-[var(--text-primary)]">
              {match.evidence.locationReason}
            </p>
          </div>
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] p-2.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Time Proximity ({match.evidence.timeScore}%)
            </p>
            <p className="mt-1 text-xs text-[var(--text-primary)]">
              {match.evidence.timeReason}
            </p>
          </div>
          {match.evidence.visualScore !== undefined ? (
            <div className="rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-2.5 sm:col-span-2 lg:col-span-4">
              <p className="text-[11px] font-medium text-[var(--accent-primary)]">
                AI Visual Attributes ({match.evidence.visualScore}%)
              </p>
              <p className="mt-1 text-xs text-[var(--text-primary)]">
                {match.evidence.visualReason}
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--accent-primary)]">
            Why this match was suggested
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
            {match.explanation}
          </p>
        </div>

        {!compact ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-secondary)]">
              Match scores are advisory only; ownership requires human review.
            </span>
            <Link
              href={`/items/${match.foundItem.id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
              Inspect &amp; Verify Ownership
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}
      </div>
    </article>
  );
}
