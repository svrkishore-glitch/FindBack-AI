-- FindBack AI — Phase 4 Private Storage Bucket & Policies for item-photos

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-photos',
  'item-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Security-definer helper so authenticated users can generate signed URLs for
-- photos attached to open/matched public listings without exposing public.items RLS.
CREATE OR REPLACE FUNCTION public.is_public_item_photo(p_object_name text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.items i
    WHERE i.image_path = p_object_name
      AND i.status IN ('open', 'matched')
  );
$$;

REVOKE ALL ON FUNCTION public.is_public_item_photo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_public_item_photo(text) TO authenticated;

-- Only authenticated users can upload into their own <user_id>/ prefix
DROP POLICY IF EXISTS "item_photos_insert_own" ON storage.objects;
CREATE POLICY "item_photos_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

-- Authenticated users can view their own uploaded photos or photos attached to open/matched listings
DROP POLICY IF EXISTS "item_photos_select_authorized" ON storage.objects;
CREATE POLICY "item_photos_select_authorized"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'item-photos'
    AND (
      (storage.foldername(name))[1] = (auth.uid())::text
      OR public.is_public_item_photo(storage.objects.name)
    )
  );

-- Authenticated users can delete only their own uploaded photos
DROP POLICY IF EXISTS "item_photos_delete_own" ON storage.objects;
CREATE POLICY "item_photos_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );
