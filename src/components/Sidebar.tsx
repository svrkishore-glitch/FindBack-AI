"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  PackageCheck,
  PackageSearch,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Lost Items", href: "/lost-items", icon: PackageSearch },
  { label: "Found Items", href: "/found-items", icon: PackageCheck },
  { label: "AI Matches", href: "/matches", icon: Sparkles },
  { label: "Verification", href: "/verification", icon: ShieldCheck },
  { label: "Activity", href: "/activity", icon: Activity },
];

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const renderContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-default)] px-4">
        <Link
          href="/"
          onClick={onClose}
          className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]">
            <Compass className="h-4 w-4" strokeWidth={1.85} />
          </div>
          <div>
            <span className="block text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              FindBack AI
            </span>
            <span className="block text-[11px] leading-tight text-[var(--text-secondary)]">
              Campus Lost &amp; Found
            </span>
          </div>
        </Link>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-0.5 px-3 py-3">
        <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Operations
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={`group flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors ${
                isActive
                  ? "bg-[var(--accent-primary-soft)] font-medium text-[var(--accent-primary)]"
                  : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    isActive
                      ? "text-[var(--accent-primary)]"
                      : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                  }`}
                  strokeWidth={1.75}
                />
                {item.label}
              </span>
            </Link>
          );
        })}

        {/* Auth-aware Account Section */}
        <p className="px-2.5 pb-1.5 pt-4 text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Account
        </p>
        {user ? (
          <>
            <Link
              href="/profile"
              onClick={onClose}
              className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                pathname === "/profile"
                  ? "bg-[var(--accent-primary-soft)] font-medium text-[var(--accent-primary)]"
                  : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <User
                className={`h-4 w-4 ${
                  pathname === "/profile"
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                }`}
                strokeWidth={1.75}
              />
              Profile
            </Link>
            <button
              type="button"
              onClick={async () => {
                onClose();
                await signOut();
                router.push("/");
              }}
              className="group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-normal text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <LogOut
                className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                strokeWidth={1.75}
              />
              Logout
            </button>
          </>
        ) : (
          <>
            <Link
              href="/login"
              onClick={onClose}
              className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                pathname === "/login"
                  ? "bg-[var(--accent-primary-soft)] font-medium text-[var(--accent-primary)]"
                  : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LogIn
                className={`h-4 w-4 ${
                  pathname === "/login"
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                }`}
                strokeWidth={1.75}
              />
              Login
            </Link>
            <Link
              href="/signup"
              onClick={onClose}
              className={`group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                pathname === "/signup"
                  ? "bg-[var(--accent-primary-soft)] font-medium text-[var(--accent-primary)]"
                  : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <UserPlus
                className={`h-4 w-4 ${
                  pathname === "/signup"
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                }`}
                strokeWidth={1.75}
              />
              Sign Up
            </Link>
          </>
        )}
      </nav>

      {/* Bottom Workspace Status */}
      <div className="border-t border-[var(--border-default)] p-3">
        <div className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              University Hub
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-secondary)]" />
              Supabase
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Connected to PostgreSQL, RLS, and private item-photo storage.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] lg:block">
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] shadow-lg">
            {renderContent(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
