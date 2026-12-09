"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  PackageCheck,
  PackageSearch,
  Plus,
  Search,
} from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { ItemCard } from "@/components/ItemCard";
import { ReportForm } from "@/components/ReportForm";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ITEM_CATEGORIES } from "@/lib/validation/reports";
import type { ItemCategory, PublicItem, ReportType } from "@/types/findback";

const CATEGORIES: Array<"All" | ItemCategory> = ["All", ...ITEM_CATEGORIES];

type SortOrder = "newest" | "oldest" | "incident_desc";

interface ItemDirectoryViewProps {
  reportType: ReportType;
}

export function ItemDirectoryView({ reportType }: ItemDirectoryViewProps) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const openReportOnLoad = searchParams.get("new") === "1";

  const [items, setItems] = useState<PublicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<"All" | ItemCategory>("All");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [showForm, setShowForm] = useState(openReportOnLoad);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const orderColumn =
        sortOrder === "incident_desc" ? "incident_at" : "created_at";
      const ascending = sortOrder === "oldest";

      const { data, error: queryError } = await supabase
        .from("public_items")
        .select(
          "id, report_type, title, category, description, location, incident_at, image_path, status, created_at, updated_at"
        )
        .eq("report_type", reportType)
        .order(orderColumn, { ascending });

      if (queryError) {
        setError(queryError.message);
        setItems([]);
      } else {
        setItems((data as PublicItem[]) ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load items.");
    } finally {
      setLoading(false);
    }
  }, [reportType, sortOrder, supabase]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return fetchItems();
    });
    return () => {
      active = false;
    };
  }, [fetchItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, selectedCategory]);

  const isLost = reportType === "lost";
  const EmptyIcon = isLost ? PackageSearch : PackageCheck;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {isLost ? "Lost Items" : "Found Items"}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {isLost
              ? "Public lost-item reports submitted across campus."
              : "Public found-item listings. Private identifying details remain protected."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSuccessMessage(null);
            setShowForm((prev) => !prev);
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
            isLost
              ? "bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)]"
              : "border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)] hover:opacity-90"
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          {isLost ? "Report Lost Item" : "Report Found Item"}
        </button>
      </div>

      {successMessage ? (
        <div className="rounded-md border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-secondary)]">
          {successMessage}
        </div>
      ) : null}

      {showForm ? (
        <ReportForm
          reportType={reportType}
          onCancel={() => setShowForm(false)}
          onSuccess={() => {
            setShowForm(false);
            setSuccessMessage(
              isLost
                ? "Your lost item report has been published."
                : "Your found item report has been published with private verification details secured."
            );
            fetchItems();
          }}
        />
      ) : null}

      {/* Search, Sort & Category Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${isLost ? "lost" : "found"} items…`}
              aria-label={`Search ${isLost ? "lost" : "found"} items`}
              className="w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor={`sort-${reportType}`}
              className="text-xs text-[var(--text-secondary)]"
            >
              Sort:
            </label>
            <select
              id={`sort-${reportType}`}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="newest">Newest reported</option>
              <option value="oldest">Oldest reported</option>
              <option value="incident_desc">Most recent incident</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? isLost
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                    : "border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] py-12 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
          Loading {isLost ? "lost" : "found"} reports from Supabase…
        </div>
      ) : error ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-4 text-xs text-[var(--status-warn-text)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Unable to load reports</p>
            <p className="mt-1">{error}</p>
          </div>
        </div>
      ) : filteredItems.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={EmptyIcon}
          title={
            items.length === 0
              ? `No ${isLost ? "lost" : "found"} reports yet`
              : "No matching items found"
          }
          description={
            items.length === 0
              ? `There are currently no open ${isLost ? "lost" : "found"} reports in the database. Be the first to submit one.`
              : "Try clearing your search query or resetting the category filter."
          }
          actionLabel={
            items.length === 0
              ? isLost
                ? "Report Lost Item"
                : "Report Found Item"
              : "Reset filters"
          }
          onAction={() => {
            if (items.length === 0) {
              setShowForm(true);
            } else {
              setSelectedCategory("All");
              setSearchQuery("");
            }
          }}
        />
      )}
    </div>
  );
}
