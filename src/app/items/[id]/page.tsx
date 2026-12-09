"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Loader2,
  Lock,
  MapPin,
  Package,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedItemPhotoUrl } from "@/lib/supabase/storage";
import type {
  ItemAiAnalysis,
  ItemPrivateDetails,
  ItemStatus,
  OwnedItem,
  PublicItem,
  VerificationQuestionItem,
} from "@/types/findback";

function ItemDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [item, setItem] = useState<PublicItem | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [privateDetails, setPrivateDetails] = useState<ItemPrivateDetails | null>(
    null
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [userLostItems, setUserLostItems] = useState<OwnedItem[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<ItemAiAnalysis | null>(null);
  const [verificationQuestions, setVerificationQuestions] = useState<
    VerificationQuestionItem[]
  >([]);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [runningAi, setRunningAi] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Claim submission state
  const [selectedLostId, setSelectedLostId] = useState("");
  const [proofDescription, setProofDescription] = useState("");
  const [additionalMessage, setAdditionalMessage] = useState("");
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  // Owner management state
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const itemId = params?.id;

  const loadItem = useCallback(async () => {
    if (!itemId) return;
    setLoading(true);
    setError(null);

    try {
      let loaded: PublicItem | null = null;
      let ownerMatch = false;

      if (user) {
        const { data: ownData } = await supabase
          .from("items")
          .select("*")
          .eq("id", itemId)
          .maybeSingle();

        if (ownData) {
          loaded = ownData as OwnedItem;
          ownerMatch = (ownData as OwnedItem).owner_id === user.id;
        }
      }

      if (!loaded) {
        const { data: pubData, error: pubError } = await supabase
          .from("public_items")
          .select("*")
          .eq("id", itemId)
          .maybeSingle();

        if (pubError) {
          setError(pubError.message);
          setLoading(false);
          return;
        }
        loaded = (pubData as PublicItem | null) ?? null;
      }

      if (!loaded) {
        setItem(null);
        setLoading(false);
        return;
      }

      setItem(loaded);
      setIsOwner(ownerMatch);

      if (loaded.image_path && user) {
        const signed = await getSignedItemPhotoUrl(supabase, loaded.image_path);
        setPhotoUrl(signed);
      } else {
        setPhotoUrl(null);
      }

      if (ownerMatch && loaded.report_type === "found") {
        const { data: privData } = await supabase
          .from("item_private_details")
          .select("*")
          .eq("item_id", loaded.id)
          .maybeSingle();
        setPrivateDetails((privData as ItemPrivateDetails | null) ?? null);
      } else {
        setPrivateDetails(null);
      }

      if (user && !ownerMatch && loaded.report_type === "found") {
        const { data: myLost } = await supabase
          .from("items")
          .select("*")
          .eq("owner_id", user.id)
          .eq("report_type", "lost")
          .in("status", ["open", "matched"])
          .order("created_at", { ascending: false });
        setUserLostItems((myLost as OwnedItem[]) ?? []);
      }

      const { data: analysisData } = await supabase
        .from("public_item_analyses")
        .select("*")
        .eq("item_id", loaded.id)
        .maybeSingle();
      setAiAnalysis((analysisData as ItemAiAnalysis | null) ?? null);

      if (user && loaded.report_type === "found") {
        const { data: qData } = await supabase
          .from("item_verification_questions")
          .select("questions")
          .eq("item_id", loaded.id)
          .maybeSingle();
        const qs = qData?.questions as VerificationQuestionItem[] | undefined;
        setVerificationQuestions(Array.isArray(qs) ? qs : []);
      } else {
        setVerificationQuestions([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load item.");
    } finally {
      setLoading(false);
    }
  }, [itemId, supabase, user]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadItem();
    });
    return () => {
      active = false;
    };
  }, [loadItem]);

  async function handleStatusChange(nextStatus: ItemStatus) {
    if (!item || !isOwner || updatingStatus) return;
    setUpdatingStatus(true);
    const { error: updateErr } = await supabase
      .from("items")
      .update({ status: nextStatus })
      .eq("id", item.id);
    setUpdatingStatus(false);
    if (updateErr) {
      setError(updateErr.message);
      return;
    }
    loadItem();
  }

  async function handleDelete() {
    if (!item || !isOwner || updatingStatus) return;
    setUpdatingStatus(true);
    const { error: delErr } = await supabase
      .from("items")
      .delete()
      .eq("id", item.id);
    setUpdatingStatus(false);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    router.push(item.report_type === "lost" ? "/lost-items" : "/found-items");
  }

  async function handleRunAiAnalysis() {
    if (!item || !isOwner || runningAi) return;
    setRunningAi(true);
    setAiMessage(null);
    try {
      const res = await fetch("/api/ai/analyze-item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const json = (await res.json()) as {
        status?: string;
        reason?: string;
        error?: string;
      };
      if (json.status === "ok") {
        setAiMessage("AI photo analysis completed.");
        loadItem();
      } else {
        setAiMessage(
          json.reason ?? json.error ?? "AI photo analysis unavailable."
        );
      }
    } catch {
      setAiMessage("Unable to reach AI analysis endpoint.");
    } finally {
      setRunningAi(false);
    }
  }

  async function handleClaimSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item || !user || claimSubmitting) return;

    setClaimError(null);
    setClaimSuccess(null);

    if (proofDescription.trim().length < 5) {
      setClaimError(
        "Please provide at least 5 characters describing distinguishing proof of ownership."
      );
      return;
    }

    setClaimSubmitting(true);
    try {
      const { error: insertErr } = await supabase.from("claims").insert({
        found_item_id: item.id,
        lost_item_id: selectedLostId || null,
        claimant_id: user.id,
        proof_description: proofDescription.trim(),
        additional_message: additionalMessage.trim(),
        status: "pending",
      });

      if (insertErr) {
        setClaimError(insertErr.message);
        return;
      }

      setClaimSuccess(
        "Ownership claim submitted. The found-item reporter will review your proof on the Verification page."
      );
      setProofDescription("");
      setAdditionalMessage("");
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : "Unable to submit claim."
      );
    } finally {
      setClaimSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-12 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
        Loading item details…
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-4 text-xs text-[var(--status-warn-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-6 text-center">
        <h1 className="text-base font-semibold text-[var(--text-primary)]">
          Report not found
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          This listing may have been resolved, withdrawn, or you do not have
          permission to view it.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const backHref = item.report_type === "lost" ? "/lost-items" : "/found-items";

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to {item.report_type === "lost" ? "Lost Items" : "Found Items"}
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Item Card */}
        <div className="space-y-4 lg:col-span-2">
          <div className="overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)]">
            <div className="relative flex h-60 items-center justify-center border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt={item.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-[var(--text-secondary)]">
                  <Package className="h-8 w-8" strokeWidth={1.5} />
                  <span className="text-xs">
                    {item.image_path && !user
                      ? "Sign in to view attached photograph"
                      : "No photograph attached"}
                  </span>
                </div>
              )}
            </div>

            <div className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${
                    item.report_type === "lost"
                      ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                  }`}
                >
                  {item.report_type}
                </span>
                <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                  {item.category}
                </span>
                <StatusBadge status={item.status} />
              </div>

              <h1 className="mt-3 text-lg font-semibold text-[var(--text-primary)]">
                {item.title}
              </h1>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.description}
              </p>

              <div className="mt-4 grid gap-3 border-t border-[var(--border-default)] pt-4 text-xs text-[var(--text-secondary)] sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>{item.location}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>
                    {new Date(item.incident_at).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* AI Extracted Visual Attributes */}
          {aiAnalysis ? (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                AI Photo Analysis ({aiAnalysis.model_name})
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {aiAnalysis.summary}
              </p>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5">
                  <span className="text-[var(--text-secondary)]">Object Type: </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {aiAnalysis.object_type}
                  </span>
                </div>
                <div className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5">
                  <span className="text-[var(--text-secondary)]">Brand / Model: </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {aiAnalysis.brand_model ?? "Not clearly visible"}
                  </span>
                </div>
                <div className="rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5 sm:col-span-2">
                  <span className="text-[var(--text-secondary)]">Dominant Colors: </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {aiAnalysis.dominant_colors.join(", ") || "N/A"}
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          {/* Owner Private Details & Management */}
          {isOwner ? (
            <div className="space-y-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Manage Your Report
              </h2>
              <div className="flex flex-wrap gap-2">
                {item.status !== "resolved" ? (
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange("resolved")}
                    className="rounded-md border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-secondary)] hover:opacity-90 disabled:opacity-60"
                  >
                    Mark as Resolved
                  </button>
                ) : null}
                {item.status !== "withdrawn" ? (
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange("withdrawn")}
                    className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                  >
                    Withdraw Report
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange("open")}
                    className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                  >
                    Reopen Report
                  </button>
                )}
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-1.5 text-xs font-medium text-[var(--status-warn-text)] hover:opacity-90 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Report
                </button>
                {item.image_path && !aiAnalysis ? (
                  <button
                    type="button"
                    disabled={runningAi}
                    onClick={handleRunAiAnalysis}
                    className="rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-primary)] hover:opacity-90 disabled:opacity-60"
                  >
                    {runningAi ? "Analyzing photo…" : "Run AI Photo Analysis"}
                  </button>
                ) : null}
              </div>

              {aiMessage ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  {aiMessage}
                </p>
              ) : null}

              {privateDetails ? (
                <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                    Your Private Verification Details (Owner Only)
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-medium text-[var(--text-primary)]">
                      Distinguishing features:
                    </span>{" "}
                    {privateDetails.distinguishing_features}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    <span className="font-medium text-[var(--text-primary)]">
                      Contact ({privateDetails.contact_method}):
                    </span>{" "}
                    {privateDetails.contact_value}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Right Sidebar: Claim Submission for Found Items */}
        <div className="space-y-4">
          {item.report_type === "found" && !isOwner ? (
            <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-secondary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Claim This Item
                </h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Describe private identifying marks or contents. The finder will
                review your proof before releasing contact details.
              </p>

              {verificationQuestions.length > 0 ? (
                <div className="mt-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
                  <p className="text-[11px] font-medium text-[var(--accent-primary)]">
                    Suggested Verification Questions
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--text-primary)]">
                    {verificationQuestions.map((vq, idx) => (
                      <li key={idx}>{vq.question}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!user ? (
                <div className="mt-4">
                  <Link
                    href={`/login?next=${encodeURIComponent(`/items/${item.id}`)}`}
                    className="inline-flex w-full items-center justify-center rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)]"
                  >
                    Sign in to submit a claim
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleClaimSubmit} className="mt-4 space-y-3">
                  {userLostItems.length > 0 ? (
                    <div>
                      <label
                        htmlFor="claim-lost-item"
                        className="block text-xs font-medium text-[var(--text-primary)]"
                      >
                        Link Your Lost Report (Optional)
                      </label>
                      <select
                        id="claim-lost-item"
                        value={selectedLostId}
                        onChange={(e) => setSelectedLostId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      >
                        <option value="">None selected</option>
                        {userLostItems.map((li) => (
                          <option key={li.id} value={li.id}>
                            {li.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="claim-proof"
                      className="block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Distinguishing Features / Proof *
                    </label>
                    <textarea
                      id="claim-proof"
                      rows={3}
                      required
                      value={proofDescription}
                      onChange={(e) => setProofDescription(e.target.value)}
                      placeholder="Describe serial numbers, stickers, scratches, or items inside…"
                      className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="claim-message"
                      className="block text-xs font-medium text-[var(--text-primary)]"
                    >
                      Additional Message (Optional)
                    </label>
                    <textarea
                      id="claim-message"
                      rows={2}
                      value={additionalMessage}
                      onChange={(e) => setAdditionalMessage(e.target.value)}
                      placeholder="When/where you lost it or preferred pickup availability…"
                      className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  {claimError ? (
                    <p className="rounded border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-2.5 py-2 text-xs text-[var(--status-warn-text)]">
                      {claimError}
                    </p>
                  ) : null}

                  {claimSuccess ? (
                    <p className="rounded border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] px-2.5 py-2 text-xs text-[var(--accent-secondary)]">
                      {claimSuccess}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={claimSubmitting}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
                  >
                    {claimSubmitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    {claimSubmitting
                      ? "Submitting…"
                      : "Submit Ownership Claim"}
                  </button>
                </form>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function ItemDetailPage() {
  return (
    <Suspense fallback={null}>
      <ItemDetailContent />
    </Suspense>
  );
}
