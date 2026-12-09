"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  FilePlus2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState } from "@/components/EmptyState";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ActivityEvent, ClaimRecord, OwnedItem } from "@/types/findback";

const ACTIVITY_ICON: Record<
  ActivityEvent["category"],
  { icon: typeof FilePlus2; color: string }
> = {
  match: {
    icon: ShieldCheck,
    color:
      "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
  },
  report: {
    icon: FilePlus2,
    color:
      "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
  },
  verification: {
    icon: ShieldCheck,
    color:
      "border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn-text)]",
  },
  recovery: {
    icon: CheckCircle2,
    color:
      "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]",
  },
};

export default function ActivityPage() {
  const { user, loading: authLoading } = useAuth();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) {
      return;
    }

    let active = true;

    async function loadActivity() {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);

      try {
        const [{ data: myItems, error: itemsErr }, { data: myClaims, error: claimsErr }] =
          await Promise.all([
            supabase
              .from("items")
              .select("*")
              .eq("owner_id", user!.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("claims")
              .select("*")
              .order("created_at", { ascending: false }),
          ]);

        if (!active) return;
        if (itemsErr) throw itemsErr;
        if (claimsErr) throw claimsErr;

        const derived: ActivityEvent[] = [];

        ((myItems as OwnedItem[]) ?? []).forEach((item) => {
          derived.push({
            id: `item-${item.id}`,
            title: `${
              item.report_type === "lost" ? "Lost" : "Found"
            } report created: ${item.title}`,
            description: `${item.category} · ${item.location} (Status: ${item.status})`,
            timestamp: item.created_at,
            category: item.status === "resolved" ? "recovery" : "report",
            href: `/items/${item.id}`,
          });
        });

        ((myClaims as ClaimRecord[]) ?? []).forEach((claim) => {
          const isClaimant = claim.claimant_id === user!.id;
          const verb =
            claim.status === "approved"
              ? "Claim approved"
              : claim.status === "rejected"
                ? "Claim rejected"
                : isClaimant
                  ? "Claim submitted"
                  : "Incoming claim received";

          derived.push({
            id: `claim-${claim.id}`,
            title: verb,
            description: `Found report #${claim.found_item_id.slice(
              0,
              8
            )} · Status: ${claim.status}`,
            timestamp: claim.updated_at || claim.created_at,
            category:
              claim.status === "approved" ? "recovery" : "verification",
            href: "/verification",
          });
        });

        derived.sort(
          (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
        );
        setEvents(derived);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load activity."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadActivity();
    return () => {
      active = false;
    };
  }, [authLoading, supabase, user]);

  if (!authLoading && !user) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Activity
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Your personal timeline of submitted reports and verification events.
          </p>
        </div>

        <EmptyState
          icon={Activity}
          title="Sign in to view your activity"
          description="Activity logs show only your own reports and claim updates. Sign in to view your timeline."
          actionLabel="Sign In"
          actionHref="/login?next=/activity"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Activity
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Chronological log of your submitted reports, claims, and resolutions.
        </p>
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-4 text-xs text-[var(--status-warn-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      ) : null}

      {loading || authLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-12 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Loading your activity…
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity recorded yet"
          description="Submit a lost or found report, or claim an item, to see your events here."
          actionLabel="Report Lost Item"
          actionHref="/lost-items?new=1"
        />
      ) : (
        <div className="divide-y divide-[var(--border-default)] rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)]">
          {events.map((event) => {
            const meta = ACTIVITY_ICON[event.category];
            const Icon = meta.icon;

            return (
              <div
                key={event.id}
                className="flex items-start gap-3.5 p-4 transition-colors hover:bg-[var(--bg-hover)]"
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${meta.color}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {event.href ? (
                      <Link
                        href={event.href}
                        className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                      >
                        {event.title}
                      </Link>
                    ) : (
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {event.title}
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <Clock className="h-3 w-3" />
                      {new Date(event.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {event.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
