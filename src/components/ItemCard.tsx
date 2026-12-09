"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Calendar,
  CreditCard,
  FileText,
  KeyRound,
  Laptop,
  MapPin,
  Package,
} from "lucide-react";
import type { ItemCategory, PublicItem } from "@/types/findback";
import { StatusBadge } from "@/components/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedItemPhotoUrl } from "@/lib/supabase/storage";
import { useAuth } from "@/components/AuthProvider";

const CATEGORY_ICON: Record<ItemCategory, typeof Laptop> = {
  Electronics: Laptop,
  Bags: Briefcase,
  "IDs & Cards": CreditCard,
  Keys: KeyRound,
  Accessories: Package,
  Documents: FileText,
  Other: Package,
};

interface ItemCardProps {
  item: PublicItem;
}

export function ItemCard({ item }: ItemCardProps) {
  const { user } = useAuth();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const CategoryIcon = CATEGORY_ICON[item.category] ?? Package;

  useEffect(() => {
    let active = true;
    if (!item.image_path || !user) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    getSignedItemPhotoUrl(supabase, item.image_path).then((url) => {
      if (active) setPhotoUrl(url);
    });

    return () => {
      active = false;
    };
  }, [item.image_path, user]);

  const formattedDate = new Date(item.incident_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <Link
      href={`/items/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] transition-colors hover:border-[var(--border-hover)]"
    >
      {/* Item photograph (signed URL when authenticated) or neutral placeholder */}
      <div className="relative flex h-32 items-center justify-center overflow-hidden border-b border-[var(--border-default)] bg-[var(--bg-subtle)]">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={item.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-secondary)]">
              <CategoryIcon className="h-5 w-5" strokeWidth={1.6} />
            </div>
            {item.image_path && !user ? (
              <span className="text-[10px] text-[var(--text-secondary)]">
                Sign in to view photo
              </span>
            ) : null}
          </div>
        )}

        <span
          className={`absolute left-3 top-3 rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${
            item.report_type === "lost"
              ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
              : "border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
          }`}
        >
          {item.report_type}
        </span>
      </div>

      {/* Item details */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-1 text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
          {item.title}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
            {item.category}
          </span>
          <StatusBadge status={item.status} />
        </div>

        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {item.description}
        </p>

        <div className="mt-auto mt-3.5 space-y-1.5 border-t border-[var(--border-default)] pt-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">{item.location}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span>{formattedDate}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
