"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ImagePlus, Loader2, Lock, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { uploadItemPhoto, validateImageFile } from "@/lib/supabase/storage";
import {
  CONTACT_METHODS,
  ITEM_CATEGORIES,
  validateReportForm,
  type ReportFormInput,
} from "@/lib/validation/reports";
import type { ContactMethod, ItemCategory, ReportType } from "@/types/findback";

interface ReportFormProps {
  reportType: ReportType;
  onSuccess: () => void;
  onCancel: () => void;
}

export function ReportForm({
  reportType,
  onSuccess,
  onCancel,
}: ReportFormProps) {
  const { user } = useAuth();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory | "">("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [incidentAt, setIncidentAt] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [distinguishingFeatures, setDistinguishingFeatures] = useState("");
  const [contactMethod, setContactMethod] = useState<ContactMethod>("email");
  const [contactValue, setContactValue] = useState("");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof ReportFormInput, string>>
  >({});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return (
      <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Sign in required to submit a {reportType} report
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Public listings can be browsed without an account, but submitting
              and managing reports requires authentication.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close form"
            className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 flex gap-2.5">
          <Link
            href={`/login?next=${encodeURIComponent(
              reportType === "lost" ? "/lost-items" : "/found-items"
            )}`}
            className="inline-flex items-center rounded-md bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)]"
          >
            Sign In / Sign Up
          </Link>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setPhotoError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }

    const err = validateImageFile(file);
    if (err) {
      setPhotoError(err);
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }

    setPhotoFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPhotoPreview(objectUrl);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || !user) return;

    setSubmitError(null);
    const validation = validateReportForm({
      reportType,
      title,
      category,
      description,
      location,
      incidentAt,
      distinguishingFeatures,
      contactMethod,
      contactValue,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    const supabase = createSupabaseBrowserClient();

    try {
      let uploadedPath: string | null = null;
      if (photoFile) {
        const uploadResult = await uploadItemPhoto(supabase, user.id, photoFile);
        if (uploadResult.error) {
          setSubmitError(`Photo upload failed: ${uploadResult.error}`);
          return;
        }
        uploadedPath = uploadResult.path;
      }

      const { data: insertedItem, error: insertError } = await supabase
        .from("items")
        .insert({
          owner_id: user.id,
          report_type: reportType,
          title: title.trim(),
          category,
          description: description.trim(),
          location: location.trim(),
          incident_at: new Date(incidentAt).toISOString(),
          image_path: uploadedPath,
          status: "open",
        })
        .select("id")
        .single();

      if (insertError || !insertedItem) {
        setSubmitError(
          insertError?.message ?? "Unable to save report. Please try again."
        );
        return;
      }

      if (reportType === "found") {
        const { error: privateError } = await supabase
          .from("item_private_details")
          .insert({
            item_id: insertedItem.id,
            owner_id: user.id,
            distinguishing_features: distinguishingFeatures.trim(),
            contact_method: contactMethod,
            contact_value: contactValue.trim(),
          });

        if (privateError) {
          setSubmitError(
            `Report created, but saving private verification details failed: ${privateError.message}`
          );
          return;
        }
      }

      // Trigger optional server-side AI agents (non-blocking if GEMINI_API_KEY is not configured)
      const aiTasks: Promise<unknown>[] = [];
      if (uploadedPath) {
        aiTasks.push(
          fetch("/api/ai/analyze-item", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemId: insertedItem.id }),
          }).catch(() => null)
        );
      }
      if (reportType === "found") {
        aiTasks.push(
          fetch("/api/ai/verification-questions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ itemId: insertedItem.id }),
          }).catch(() => null)
        );
      }
      if (aiTasks.length > 0) {
        await Promise.all(aiTasks);
      }

      onSuccess();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unexpected submission error."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-5"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {reportType === "lost" ? "Report Lost Item" : "Report Found Item"}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {reportType === "lost"
              ? "Provide clear details to help match against found reports."
              : "Keep unique identifying marks in the private verification section below."}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close form"
          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="report-title"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Item Title *
          </label>
          <input
            id="report-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Black Sony WH-1000XM5 Headphones"
            className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {fieldErrors.title ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-category"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Category *
          </label>
          <select
            id="report-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ItemCategory | "")}
            className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="">Select category…</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          {fieldErrors.category ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {fieldErrors.category}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-location"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            {reportType === "lost" ? "Last Known Location *" : "Found Location *"}
          </label>
          <input
            id="report-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Central Library, 3rd Floor Quiet Zone"
            className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {fieldErrors.location ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {fieldErrors.location}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="report-incident-at"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            {reportType === "lost"
              ? "Approximate Date & Time *"
              : "Date & Time Found *"}
          </label>
          <input
            id="report-incident-at"
            type="datetime-local"
            value={incidentAt}
            onChange={(e) => setIncidentAt(e.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {fieldErrors.incidentAt ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {fieldErrors.incidentAt}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="report-description"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            {reportType === "lost" ? "Description *" : "Public Description *"}
          </label>
          <textarea
            id="report-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              reportType === "lost"
                ? "Color, brand, model, case, or general condition…"
                : "General appearance only — do not reveal private serial numbers or hidden marks here."
            }
            className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {fieldErrors.description ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {fieldErrors.description}
            </p>
          ) : null}
        </div>

        {/* Optional Photograph Upload */}
        <div className="sm:col-span-2">
          <label
            htmlFor="report-photo"
            className="block text-xs font-medium text-[var(--text-primary)]"
          >
            Photograph (Optional · JPEG, PNG, or WebP · Max 5 MB)
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">
              <ImagePlus className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{photoFile ? photoFile.name : "Choose image file"}</span>
              <input
                id="report-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {photoPreview ? (
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreview}
                  alt="Preview"
                  className="h-12 w-12 rounded-md border border-[var(--border-default)] object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    setPhotoPreview(null);
                  }}
                  className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Remove
                </button>
              </div>
            ) : null}
          </div>
          {photoError ? (
            <p className="mt-1 text-xs text-[var(--status-warn-text)]">
              {photoError}
            </p>
          ) : null}
        </div>

        {/* Private Verification & Contact Details (Found items only) */}
        {reportType === "found" ? (
          <div className="space-y-3 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 sm:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
              Private Verification &amp; Contact Information
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Stored in a protected table. Never visible in public listings;
              contact details are only disclosed after you approve a claim.
            </p>

            <div>
              <label
                htmlFor="private-features"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Private Distinguishing Features *
              </label>
              <textarea
                id="private-features"
                rows={2}
                value={distinguishingFeatures}
                onChange={(e) => setDistinguishingFeatures(e.target.value)}
                placeholder="e.g. Engraved initials, sticker inside lid, lock screen wallpaper…"
                className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {fieldErrors.distinguishingFeatures ? (
                <p className="mt-1 text-xs text-[var(--status-warn-text)]">
                  {fieldErrors.distinguishingFeatures}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="contact-method"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Contact Preference *
                </label>
                <select
                  id="contact-method"
                  value={contactMethod}
                  onChange={(e) =>
                    setContactMethod(e.target.value as ContactMethod)
                  }
                  className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {CONTACT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="contact-value"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Contact Details *
                </label>
                <input
                  id="contact-value"
                  type="text"
                  value={contactValue}
                  onChange={(e) => setContactValue(e.target.value)}
                  placeholder="e.g. finder@university.edu or Union Desk #2"
                  className="mt-1 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                {fieldErrors.contactValue ? (
                  <p className="mt-1 text-xs text-[var(--status-warn-text)]">
                    {fieldErrors.contactValue}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {submitError ? (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-xs text-[var(--status-warn-text)]"
        >
          {submitError}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-4 py-2 text-xs font-medium text-[var(--accent-primary-contrast)] hover:bg-[var(--accent-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {submitting
            ? "Submitting…"
            : reportType === "lost"
              ? "Submit Lost Report"
              : "Submit Found Report"}
        </button>
      </div>
    </form>
  );
}
