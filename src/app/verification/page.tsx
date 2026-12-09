"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ApprovedClaimContact,
  ClaimRecord,
  ItemPrivateDetails,
  OwnedItem,
} from "@/types/findback";

interface EnrichedClaim extends ClaimRecord {
  foundItemTitle?: string;
  privateFeatures?: string;
}

export default function VerificationPage() {
  const { user, loading: authLoading } = useAuth();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [incomingClaims, setIncomingClaims] = useState<EnrichedClaim[]>([]);
  const [myClaims, setMyClaims] = useState<EnrichedClaim[]>([]);
  const [approvedContacts, setApprovedContacts] = useState<
    Record<string, ApprovedClaimContact>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [{ data: myFoundItems, error: itemsErr }, { data: allClaims, error: claimsErr }] =
        await Promise.all([
          supabase
            .from("items")
            .select("id, title, report_type, owner_id")
            .eq("owner_id", user.id)
            .eq("report_type", "found"),
          supabase
            .from("claims")
            .select("*")
            .order("created_at", { ascending: false }),
        ]);

      if (itemsErr) throw itemsErr;
      if (claimsErr) throw claimsErr;

      const foundList = (myFoundItems as Pick<OwnedItem, "id" | "title">[]) ?? [];
      const foundMap = new Map(foundList.map((i) => [i.id, i.title]));

      const privateMap = new Map<string, string>();
      if (foundList.length > 0) {
        const { data: privList } = await supabase
          .from("item_private_details")
          .select("item_id, distinguishing_features")
          .in(
            "item_id",
            foundList.map((f) => f.id)
          );
        ((privList as Pick<ItemPrivateDetails, "item_id" | "distinguishing_features">[]) ?? [])
          .forEach((p) => {
            privateMap.set(p.item_id, p.distinguishing_features);
          });
      }

      const claimsList = (allClaims as ClaimRecord[]) ?? [];

      const incoming: EnrichedClaim[] = [];
      const submitted: EnrichedClaim[] = [];

      for (const claim of claimsList) {
        if (foundMap.has(claim.found_item_id)) {
          incoming.push({
            ...claim,
            foundItemTitle: foundMap.get(claim.found_item_id),
            privateFeatures: privateMap.get(claim.found_item_id),
          });
        }
        if (claim.claimant_id === user.id) {
          submitted.push(claim);
        }
      }

      setIncomingClaims(incoming);
      setMyClaims(submitted);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load verification data."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadClaims();
    });
    return () => {
      active = false;
    };
  }, [authLoading, loadClaims]);

  async function handleReview(claimId: string, decision: "approved" | "rejected") {
    if (processingId) return;
    setProcessingId(claimId);
    setError(null);

    const { error: rpcError } = await supabase.rpc("review_claim", {
      p_claim_id: claimId,
      p_decision: decision,
    });

    setProcessingId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    loadClaims();
  }

  async function handleRevealContact(claimId: string) {
    if (processingId) return;
    setProcessingId(claimId);
    setError(null);

    const { data, error: rpcError } = await supabase.rpc(
      "get_approved_claim_contact",
      { p_claim_id: claimId }
    );

    setProcessingId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setApprovedContacts((prev) => ({
        ...prev,
        [claimId]: row as ApprovedClaimContact,
      }));
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Verification
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Review incoming ownership claims or check the status of your own
            claims.
          </p>
        </div>

        <EmptyState
          icon={ShieldCheck}
          title="Sign in to manage ownership verification"
          description="Ownership claims and private contact release are protected by Row Level Security. Sign in to review claims on your found reports or track your submitted claims."
          actionLabel="Sign In"
          actionHref="/login?next=/verification"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Verification
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Human-reviewed ownership verification. Contact details are only
          disclosed to the claimant after approval.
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
          Loading verification queue…
        </div>
      ) : (
        <>
          {/* Incoming Claims for Found-Item Owners */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Incoming Claims to Review ({incomingClaims.length})
            </h2>

            {incomingClaims.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No incoming claims on your found reports"
                description="When someone submits ownership proof for a found item you reported, it will appear here for side-by-side comparison."
                actionLabel="View Found Items"
                actionHref="/found-items"
              />
            ) : (
              <div className="space-y-3">
                {incomingClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
                      <div>
                        <Link
                          href={`/items/${claim.found_item_id}`}
                          className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                        >
                          {claim.foundItemTitle ?? "Found Item"}
                        </Link>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Submitted {new Date(claim.created_at).toLocaleString()}
                        </p>
                      </div>
                      <StatusBadge status={claim.status} />
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
                        <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Claimant&apos;s Submitted Proof
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                          {claim.proof_description}
                        </p>
                        {claim.additional_message ? (
                          <p className="mt-2 text-xs text-[var(--text-secondary)]">
                            Note: {claim.additional_message}
                          </p>
                        ) : null}
                      </div>

                      <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-secondary)]">
                          <Lock className="h-3 w-3" />
                          Your Private Distinguishing Features
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                          {claim.privateFeatures ??
                            "No private distinguishing features recorded."}
                        </p>
                      </div>
                    </div>

                    {claim.status === "pending" ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={processingId === claim.id}
                          onClick={() => handleReview(claim.id, "approved")}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-secondary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve Claim
                        </button>
                        <button
                          type="button"
                          disabled={processingId === claim.id}
                          onClick={() => handleReview(claim.id, "rejected")}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* My Submitted Claims */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Your Submitted Claims ({myClaims.length})
            </h2>

            {myClaims.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="You haven't submitted any claims yet"
                description="Browse Found Items and submit distinguishing proof on a matching report to start verification."
                actionLabel="Browse Found Items"
                actionHref="/found-items"
              />
            ) : (
              <div className="space-y-3">
                {myClaims.map((claim) => {
                  const revealed = approvedContacts[claim.id];
                  return (
                    <div
                      key={claim.id}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <Link
                            href={`/items/${claim.found_item_id}`}
                            className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                          >
                            Found Report #{claim.found_item_id.slice(0, 8)}
                          </Link>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            Submitted {new Date(claim.created_at).toLocaleString()}
                          </p>
                        </div>
                        <StatusBadge status={claim.status} />
                      </div>

                      <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
                        Proof submitted: {claim.proof_description}
                      </p>

                      {claim.status === "approved" ? (
                        <div className="mt-3">
                          {revealed ? (
                            <div className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] px-3 py-2 text-xs text-[var(--accent-secondary)]">
                              <Mail className="h-3.5 w-3.5" />
                              <span>
                                Approved contact ({revealed.contact_method}):{" "}
                                <strong className="font-semibold">
                                  {revealed.contact_value}
                                </strong>
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={processingId === claim.id}
                              onClick={() => handleRevealContact(claim.id)}
                              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              Reveal Approved Contact Info
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
