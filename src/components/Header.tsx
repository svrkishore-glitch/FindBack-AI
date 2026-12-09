"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  User,
  UserPlus,
} from "lucide-react";
import { NAV_ITEMS } from "@/components/Sidebar";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";

interface HeaderProps {
  onOpenMenu: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  "/login": "Login",
  "/signup": "Sign Up",
  "/forgot-password": "Reset Password",
  "/profile": "Profile",
};

export function Header({ onOpenMenu }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const { theme, toggleTheme } = useTheme();
  const { user, displayName, loading: authLoading, signOut } = useAuth();

  useEffect(() => {
    if (!notifOpen && !profileOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifOpen, profileOpen]);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    );
  const pageTitle =
    currentNav?.label ?? ROUTE_TITLES[pathname] ?? "FindBack AI";

  const themeLabel =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  const initials = displayName
    ? displayName
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? "")
        .join("")
    : "FB";

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchValue.trim();
    const target = pathname === "/found-items" ? "/found-items" : "/lost-items";
    router.push(q ? `${target}?q=${encodeURIComponent(q)}` : target);
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--border-default)] bg-[var(--bg-sidebar)] px-4 sm:px-6">
      {/* Left: mobile menu + current section */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {pageTitle}
          </span>
          <span className="hidden rounded border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] sm:inline-block">
            Main Campus
          </span>
        </div>
      </div>

      {/* Right: live search, theme toggle, notifications, auth profile */}
      <div className="flex items-center gap-2">
        <form
          onSubmit={handleSearchSubmit}
          className="hidden items-center gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs focus-within:border-[var(--accent-primary)] md:flex md:w-52"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search items or locations…"
            aria-label="Search lost and found items"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
        </form>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={themeLabel}
          title={themeLabel}
          suppressHydrationWarning
          data-testid="theme-toggle"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
        >
          <Sun className="h-4 w-4 dark:hidden" strokeWidth={1.75} />
          <Moon className="hidden h-4 w-4 dark:block" strokeWidth={1.75} />
        </button>

        {/* Notification indicator */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Toggle notifications"
            aria-expanded={notifOpen}
            className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <Bell className="h-4 w-4" strokeWidth={1.75} />
          </button>

          {notifOpen ? (
            <div className="absolute right-0 mt-2 w-72 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-3 shadow-md">
              <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Activity &amp; Alerts
                </span>
                <Link
                  href="/activity"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                >
                  Open log
                </Link>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {user
                  ? "View your live report, match, and claim updates on the Activity and Verification pages."
                  : "Sign in to receive updates on your submitted reports and ownership claims."}
              </p>
            </div>
          ) : null}
        </div>

        {/* Auth / User profile menu */}
        {authLoading ? (
          <div className="h-8 w-24 animate-pulse rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)]" />
        ) : user ? (
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              aria-label="User profile menu"
              className="flex items-center gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] py-1 pl-1.5 pr-2 hover:border-[var(--border-hover)] hover:bg-[var(--bg-hover)]"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded bg-[var(--accent-primary-soft)] text-[11px] font-semibold text-[var(--accent-primary)]">
                {initials}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[110px] truncate text-xs font-medium leading-none text-[var(--text-primary)]">
                  {displayName ?? "Campus User"}
                </p>
                <p className="mt-0.5 max-w-[110px] truncate text-[10px] leading-none text-[var(--text-secondary)]">
                  {user.email}
                </p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            </button>

            {profileOpen ? (
              <div className="absolute right-0 mt-2 w-52 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-1.5 shadow-md">
                <div className="border-b border-[var(--border-default)] px-2.5 py-2">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {displayName ?? "Campus User"}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {user.email}
                  </p>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="mt-1 flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  Profile
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    setProfileOpen(false);
                    await signOut();
                    router.push("/");
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Link
              href="/login"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login</span>
            </Link>
            <Link
              href="/signup"
              className="hidden h-8 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 text-xs font-medium text-[var(--accent-primary-contrast)] transition-colors hover:bg-[var(--accent-primary-hover)] sm:inline-flex"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Sign Up</span>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
