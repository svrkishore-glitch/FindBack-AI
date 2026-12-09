"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  PackageCheck,
  PackageSearch,
  Plus,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState } from "@/components/EmptyState";
import { ItemCard } from "@/components/ItemCard";
import { MatchCard } from "@/components/MatchCard";
import { StatCard } from "@/components/StatCard";
import { orchestrateMatching } from "@/lib/ai/orchestrator";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ItemAiAnalysis,
  MatchCandidate,
  PublicItem,
  StatMetric,
} from "@/types/findback";

const STAT_ICONS = {
  "lost-reports": PackageSearch,
  "found-reports": PackageCheck,
  "potential-matches": Sparkles,
  "recovered-items": CheckCircle2,
} as const;

export default function DashboardPage() {
  const { user, displayName } = useAuth();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [recentItems, setRecentItems] = useState<PublicItem[]>([]);
  const [topMatch, setTopMatch] = useState<MatchCandidate | null>(null);
  const [stats, setStats] = useState<StatMetric[]>([
    {
      id: "lost-reports",
      label: "Active Lost Reports",
      value: "0",
      change: "Open lost listings",
      accent: "violet",
    },
    {
      id: "found-reports",
      label: "Active Found Reports",
      value: "0",
      change: "Open found listings",
      accent: "cyan",
    },
    {
      id: "potential-matches",
      label: "Suggested Matches",
      value: "0",
      change: "Deterministic pairings",
      accent: "amber",
    },
    {
      id: "recovered-items",
      label: "Resolved Reports",
      value: "0",
      change: "Confirmed handoffs",
      accent: "emerald",
    },
  ]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError(null);

      try {
        const [
          { data: statsData, error: statsErr },
          { data: itemsData, error: itemsErr },
          { data: analysesData, error: analysesErr },
        ] = await Promise.all([
          supabase.rpc("get_campus_stats"),
          supabase
            .from("public_items")
            .select(
              "id, report_type, title, category, description, location, incident_at, image_path, status, created_at, updated_at"
            )
            .order("created_at", { ascending: false })
            .limit(60),
          supabase.from("public_item_analyses").select("*"),
        ]);

        if (!active) return;

        if (statsErr) throw statsErr;
        if (itemsErr) throw itemsErr;

        const items = (itemsData as PublicItem[]) ?? [];
        const analyses = !analysesErr
          ? ((analysesData as ItemAiAnalysis[]) ?? [])
          : [];
        const matches = orchestrateMatching({ items, analyses });

        const row = Array.isArray(statsData) ? statsData[0] : statsData;
        const activeLost = Number(row?.active_lost_count ?? 0);
        const activeFound = Number(row?.active_found_count ?? 0);
        const resolvedCount = Number(row?.resolved_count ?? 0);

        setRecentItems(items.slice(0, 6));
        setTopMatch(matches[0] ?? null);
        setStats([
          {
            id: "lost-reports",
            label: "Active Lost Reports",
            value: String(activeLost),
            change: "Open lost listings",
            accent: "violet",
          },
          {
            id: "found-reports",
            label: "Active Found Reports",
            value: String(activeFound),
            change: "Open found listings",
            accent: "cyan",
          },
          {
            id: "potential-matches",
            label: "Suggested Matches",
            value: String(matches.length),
            change: "Deterministic pairings",
            accent: "amber",
          },
          {
            id: "recovered-items",
            label: "Resolved Reports",
            value: String(resolvedCount),
            change: "Confirmed handoffs",
            accent: "emerald",
          },
        ]);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [supabase]);

  const greetingName = user && displayName ? displayName.split(/\s+/)[0] : null;

  return (
    <div className="space-y-6">
      {/* Compact Operations Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {greetingName ? `Good morning, ${greetingName}` : "Campus Lost & Found"}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Here&apos;s what&apos;s happening across your campus.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <Link
            href="/lost-items?new=1"
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] transition-colors hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Report Lost Item
          </Link>
          <Link
            href="/found-items?new=1"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-hover)] hover:bg-[var(--bg-hover)]"
          >
            <PackageCheck className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
            Report Found Item
          </Link>
        </div>
      </section>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-4 text-xs text-[var(--status-warn-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Database query notice</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      ) : null}

      {/* Four Compact Statistics */}
      <section aria-label="Campus statistics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((metric) => {
            const Icon =
              STAT_ICONS[metric.id as keyof typeof STAT_ICONS] ?? Sparkles;
            return <StatCard key={metric.id} metric={metric} icon={Icon} />;
          })}
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-10 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Loading live campus reports…
        </div>
      ) : (
        <>
          {/* Matching Activity */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Matching Activity
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Highest-scoring deterministic pairing between open lost and
                  found reports
                </p>
              </div>
              <Link
                href="/matches"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
              >
                View all matches
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {topMatch ? (
              <MatchCard match={topMatch} />
            ) : (
              <EmptyState
                icon={Sparkles}
                title="No suggested matches yet"
                description="When open lost and found reports share category, keywords, location, or timing, suggested matches will appear here."
                actionLabel="View Matches Page"
                actionHref="/matches"
              />
            )}
          </section>

          {/* Recent Reports */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Recent Reports
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Latest open lost and found submissions
                </p>
              </div>
              <Link
                href="/lost-items"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
              >
                Browse all items
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentItems.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recentItems.map((item) => (
                  <ItemCard key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={PackageSearch}
                title="No reports submitted yet"
                description="Submit a lost or found report to start tracking campus belongings."
                actionLabel="Report Lost Item"
                actionHref="/lost-items?new=1"
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
