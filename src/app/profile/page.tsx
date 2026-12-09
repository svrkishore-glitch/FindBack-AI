"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, LogOut, Save, User } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ItemCard } from "@/components/ItemCard";
import { EmptyState } from "@/components/EmptyState";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { OwnedItem } from "@/types/findback";

export default function ProfilePage() {
  const router = useRouter();
  const { user, displayName, loading: authLoading, signOut, refreshAuth } = useAuth();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [nameInput, setNameInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [myItems, setMyItems] = useState<OwnedItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=/profile");
    }
  }, [authLoading, router, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setNameInput(displayName ?? "");
      setLoadingItems(true);
      const { data } = await supabase
        .from("items")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });
      if (active) {
        setMyItems((data as OwnedItem[]) ?? []);
        setLoadingItems(false);
      }
    });
    return () => {
      active = false;
    };
  }, [displayName, supabase, user]);

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault();
    if (!user || savingProfile) return;

    setProfileErr(null);
    setProfileMsg(null);
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      setProfileErr("Display name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    const { error } = await supabase
      .from("profiles")
      .upsert({ id: user.id, display_name: trimmed });
    setSavingProfile(false);

    if (error) {
      setProfileErr(error.message);
      return;
    }

    await refreshAuth();
    setProfileMsg("Profile display name updated.");
  }

  async function handlePasswordUpdate(e: FormEvent) {
    e.preventDefault();
    if (!user || savingPassword) return;

    setPasswordErr(null);
    setPasswordMsg(null);
    if (newPassword.length < 6) {
      setPasswordErr("New password must be at least 6 characters.");
      return;
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      setPasswordErr(error.message);
      return;
    }

    setNewPassword("");
    setPasswordMsg("Password updated successfully.");
  }

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-12 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
        Checking session…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Profile &amp; Account
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Signed in as{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {user.email}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await signOut();
            router.push("/");
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Display Name Form */}
        <form
          onSubmit={handleProfileSave}
          className="space-y-3.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5"
        >
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Display Name
          </h2>
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Public Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {profileErr ? (
            <p className="text-xs text-[var(--status-warn-text)]">
              {profileErr}
            </p>
          ) : null}
          {profileMsg ? (
            <p className="text-xs text-[var(--accent-secondary)]">
              {profileMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {savingProfile ? "Saving…" : "Save Profile"}
          </button>
        </form>

        {/* Update Password Form */}
        <form
          onSubmit={handlePasswordUpdate}
          className="space-y-3.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5"
        >
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Update Password
          </h2>
          <div>
            <label
              htmlFor="profile-new-password"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              New Password
            </label>
            <input
              id="profile-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {passwordErr ? (
            <p className="text-xs text-[var(--status-warn-text)]">
              {passwordErr}
            </p>
          ) : null}
          {passwordMsg ? (
            <p className="text-xs text-[var(--accent-secondary)]">
              {passwordMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
          >
            {savingPassword ? "Updating…" : "Update Password"}
          </button>
        </form>
      </div>

      {/* User's Own Reports */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Your Submitted Reports ({myItems.length})
          </h2>
          <Link
            href="/lost-items?new=1"
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
          >
            + New Report
          </Link>
        </div>

        {loadingItems ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-10 text-xs text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
            Loading your reports…
          </div>
        ) : myItems.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myItems.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={User}
            title="You haven't submitted any reports yet"
            description="Your lost and found reports will appear here so you can update status or delete them."
            actionLabel="Report Lost Item"
            actionHref="/lost-items?new=1"
          />
        )}
      </section>
    </div>
  );
}
