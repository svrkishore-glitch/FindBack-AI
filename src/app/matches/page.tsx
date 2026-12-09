"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Info, Loader2, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { MatchCard } from "@/components/MatchCard";
import { orchestrateMatching } from "@/lib/ai/orchestrator";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ItemAiAnalysis, MatchCandidate, PublicItem } from "@/types/findback";

export default function MatchesPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [statusRes, itemsRes, analysesRes] = await Promise.all([
          fetch("/api/ai/status")
            .then((r) => r.json())
            .catch(() => ({ geminiConfigured: false })),
          supabase
            .from("public_items")
            .select(
              "id, report_type, title, category, description, location, incident_at, image_path, status, created_at, updated_at"
            )
            .order("created_at", { ascending: false })
            .limit(100),
          supabase.from("public_item_analyses").select("*"),
        ]);

        if (!active) return;

        setGeminiConfigured(Boolean(statusRes?.geminiConfigured));

        if (itemsRes.error) {
          setError(itemsRes.error.message);
          setMatches([]);
        } else {
          const items = (itemsRes.data as PublicItem[]) ?? [];
          const analyses = !analysesRes.error
            ? ((analysesRes.data as ItemAiAnalysis[]) ?? [])
            : [];
          setMatches(orchestrateMatching({ items, analyses }));
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to compute matches."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [supabase]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          AI Matches
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Matching engine combining category, description, location, time
          proximity, and extracted AI visual attributes when available.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
        <p className="leading-relaxed">
          {geminiConfigured
            ? "Gemini AI visual analysis is enabled on the server. Pairs with analyzed photos use AI-assisted attribute scoring; pairs without photos use deterministic metadata fallback."
            : "Gemini API key is not configured on the server yet. Currently running in deterministic metadata fallback mode (category, description, location, and time)."}
          {" "}Match scores are advisory only and never prove ownership.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-12 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Evaluating lost and found reports…
        </div>
      ) : error ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-4 text-xs text-[var(--status-warn-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Unable to load matches</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      ) : matches.length > 0 ? (
        <div className="space-y-4">
          {matches.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No suggested matches yet"
          description="Potential matches appear automatically when open lost and found reports share category, keyword, location, or timestamp overlap."
          actionLabel="Browse Found Items"
          actionHref="/found-items"
        />
      )}
    </div>
  );
}
