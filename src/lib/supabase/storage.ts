import type { SupabaseClient } from "@supabase/supabase-js";

export const ITEM_PHOTOS_BUCKET = "item-photos";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function validateImageFile(file: File): string | null {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return "Only JPEG, PNG, and WebP images are supported.";
  }

  if (file.size <= 0) {
    return "Selected image file is empty.";
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return "Image size must be 5 MB or smaller.";
  }

  return null;
}

export async function uploadItemPhoto(
  supabase: SupabaseClient,
  userId: string,
  file: File
): Promise<{ path: string | null; error: string | null }> {
  const validationError = validateImageFile(file);
  if (validationError) {
    return { path: null, error: validationError };
  }

  const ext = MIME_TO_EXT[file.type] ?? "jpg";
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/${uniqueId}.${ext}`;

  const { error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    return { path: null, error: error.message };
  }

  return { path, error: null };
}

export async function getSignedItemPhotoUrl(
  supabase: SupabaseClient,
  path: string
): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    return null;
  }

  return data.signedUrl;
}
