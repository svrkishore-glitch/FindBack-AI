-- ============================================================================
-- FindBack AI — Complete Supabase Setup Script (Schema, RLS, RPCs, Storage)
-- Paste and run this entire script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

BEGIN;

-- FindBack AI — Phase 4 Hardened Initial Schema, RLS Policies, Triggers, and Secure RPCs
-- Run via supabase/setup_all.sql in Supabase Dashboard -> SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.timezone('utc', pg_catalog.now());
  RETURN NEW;
END;
$$;

-- 2. Profiles table (linked to auth.users; no client-editable role/admin fields)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      NULLIF(pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'Campus User'
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 3. Items table (public listing metadata; owner_id protected from anon)
CREATE TABLE IF NOT EXISTS public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  report_type text NOT NULL CHECK (report_type IN ('lost', 'found')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  category text NOT NULL CHECK (
    category IN (
      'Electronics',
      'Bags',
      'IDs & Cards',
      'Keys',
      'Accessories',
      'Documents',
      'Other'
    )
  ),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 2000),
  location text NOT NULL CHECK (char_length(trim(location)) BETWEEN 2 AND 200),
  incident_at timestamptz NOT NULL,
  image_path text,
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'matched', 'resolved', 'withdrawn')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_items_type_status_created
  ON public.items (report_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_owner_created
  ON public.items (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_category
  ON public.items (category);

DROP TRIGGER IF EXISTS trg_items_updated_at ON public.items;
CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Item private details (sensitive ownership & contact info)
CREATE TABLE IF NOT EXISTS public.item_private_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL UNIQUE REFERENCES public.items(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  distinguishing_features text NOT NULL DEFAULT '',
  contact_method text NOT NULL CHECK (
    contact_method IN ('email', 'phone', 'campus_desk', 'other')
  ),
  contact_value text NOT NULL CHECK (char_length(trim(contact_value)) BETWEEN 2 AND 200),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_item_private_details_owner
  ON public.item_private_details (owner_id);

DROP TRIGGER IF EXISTS trg_item_private_details_updated_at ON public.item_private_details;
CREATE TRIGGER trg_item_private_details_updated_at
  BEFORE UPDATE ON public.item_private_details
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Claims table (ownership verification requests)
CREATE TABLE IF NOT EXISTS public.claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  found_item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  lost_item_id uuid REFERENCES public.items(id) ON DELETE SET NULL,
  claimant_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  proof_description text NOT NULL CHECK (char_length(trim(proof_description)) BETWEEN 5 AND 2000),
  additional_message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_claims_found_item
  ON public.claims (found_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_claimant
  ON public.claims (claimant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_unique_pending
  ON public.claims (found_item_id, claimant_id)
  WHERE status = 'pending';

DROP TRIGGER IF EXISTS trg_claims_updated_at ON public.claims;
CREATE TRIGGER trg_claims_updated_at
  BEFORE UPDATE ON public.claims
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Safe Public Listing View
-- Deliberately uses default view-owner execution (security_invoker = false)
-- so anon and authenticated users can browse open/matched listings without
-- having direct SELECT access on public.items or seeing owner_id/private fields.
CREATE OR REPLACE VIEW public.public_items AS
SELECT
  id,
  report_type,
  title,
  category,
  description,
  location,
  incident_at,
  image_path,
  status,
  created_at,
  updated_at
FROM public.items
WHERE status IN ('open', 'matched');

REVOKE ALL ON public.public_items FROM PUBLIC;
GRANT SELECT ON public.public_items TO anon, authenticated;

-- 7. Enable Row Level Security on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_private_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

-- Restrict base table privileges
REVOKE ALL ON public.profiles FROM PUBLIC, anon;
REVOKE ALL ON public.items FROM PUBLIC, anon;
REVOKE ALL ON public.item_private_details FROM PUBLIC, anon;
REVOKE ALL ON public.claims FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_private_details TO authenticated;
-- No direct UPDATE privilege on public.claims: all status transitions MUST go through public.review_claim().
GRANT SELECT, INSERT, DELETE ON public.claims TO authenticated;

-- Profiles RLS policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Items RLS policies (authenticated users can read their own items or items linked to their claims; public browsing uses public_items view)
DROP POLICY IF EXISTS "items_select_own_or_claimed" ON public.items;
CREATE POLICY "items_select_own_or_claimed"
  ON public.items FOR SELECT
  TO authenticated
  USING (
    auth.uid() = owner_id
    OR EXISTS (
      SELECT 1 FROM public.claims c
      WHERE (c.found_item_id = items.id OR c.lost_item_id = items.id)
        AND c.claimant_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "items_insert_own" ON public.items;
CREATE POLICY "items_insert_own"
  ON public.items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "items_update_own" ON public.items;
CREATE POLICY "items_update_own"
  ON public.items FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "items_delete_own" ON public.items;
CREATE POLICY "items_delete_own"
  ON public.items FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- Item private details RLS policies (strictly owner-only)
DROP POLICY IF EXISTS "private_details_select_own" ON public.item_private_details;
CREATE POLICY "private_details_select_own"
  ON public.item_private_details FOR SELECT
  TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "private_details_insert_own" ON public.item_private_details;
CREATE POLICY "private_details_insert_own"
  ON public.item_private_details FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = item_id AND i.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "private_details_update_own" ON public.item_private_details;
CREATE POLICY "private_details_update_own"
  ON public.item_private_details FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "private_details_delete_own" ON public.item_private_details;
CREATE POLICY "private_details_delete_own"
  ON public.item_private_details FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- Claims RLS policies (no direct UPDATE policy; only review_claim() can approve/reject)
DROP POLICY IF EXISTS "claims_select_authorized" ON public.claims;
CREATE POLICY "claims_select_authorized"
  ON public.claims FOR SELECT
  TO authenticated
  USING (
    auth.uid() = claimant_id
    OR EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = claims.found_item_id AND i.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "claims_insert_claimant" ON public.claims;
CREATE POLICY "claims_insert_claimant"
  ON public.claims FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = claimant_id
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.items fi
      WHERE fi.id = found_item_id
        AND fi.report_type = 'found'
        AND fi.status IN ('open', 'matched')
        AND fi.owner_id <> auth.uid()
    )
    AND (
      lost_item_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.items li
        WHERE li.id = lost_item_id
          AND li.report_type = 'lost'
          AND li.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "claims_update_found_owner" ON public.claims;

DROP POLICY IF EXISTS "claims_delete_own_pending" ON public.claims;
CREATE POLICY "claims_delete_own_pending"
  ON public.claims FOR DELETE
  TO authenticated
  USING (auth.uid() = claimant_id AND status = 'pending');

-- 8. Secure RPCs for Claim Review and Approved Contact Disclosure
CREATE OR REPLACE FUNCTION public.review_claim(p_claim_id uuid, p_decision text)
RETURNS public.claims
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_claim public.claims;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: must be approved or rejected';
  END IF;

  SELECT c.* INTO v_claim
  FROM public.claims c
  JOIN public.items fi ON fi.id = c.found_item_id
  WHERE c.id = p_claim_id
    AND fi.owner_id = v_uid
  FOR UPDATE OF c;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found or unauthorized';
  END IF;

  IF v_claim.status <> 'pending' THEN
    RAISE EXCEPTION 'Claim has already been reviewed';
  END IF;

  UPDATE public.claims
  SET status = p_decision
  WHERE id = p_claim_id
  RETURNING * INTO v_claim;

  IF p_decision = 'approved' THEN
    UPDATE public.items
    SET status = 'resolved'
    WHERE id = v_claim.found_item_id;

    IF v_claim.lost_item_id IS NOT NULL THEN
      UPDATE public.items
      SET status = 'resolved'
      WHERE id = v_claim.lost_item_id AND owner_id = v_claim.claimant_id;
    END IF;
  END IF;

  RETURN v_claim;
END;
$$;

REVOKE ALL ON FUNCTION public.review_claim(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_claim(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_approved_claim_contact(p_claim_id uuid)
RETURNS TABLE (
  contact_method text,
  contact_value text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT
    ipd.contact_method,
    ipd.contact_value
  FROM public.claims c
  JOIN public.item_private_details ipd ON ipd.item_id = c.found_item_id
  WHERE c.id = p_claim_id
    AND c.claimant_id = v_uid
    AND c.status = 'approved';
END;
$$;

REVOKE ALL ON FUNCTION public.get_approved_claim_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_approved_claim_contact(uuid) TO authenticated;

-- 9. Dashboard & Public Stats RPC (returns aggregate counts only, no private rows)
CREATE OR REPLACE FUNCTION public.get_campus_stats()
RETURNS TABLE (
  active_lost_count bigint,
  active_found_count bigint,
  resolved_count bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    COUNT(*) FILTER (WHERE report_type = 'lost' AND status IN ('open', 'matched')) AS active_lost_count,
    COUNT(*) FILTER (WHERE report_type = 'found' AND status IN ('open', 'matched')) AS active_found_count,
    COUNT(*) FILTER (WHERE status = 'resolved') AS resolved_count
  FROM public.items;
$$;

REVOKE ALL ON FUNCTION public.get_campus_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_campus_stats() TO anon, authenticated;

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

COMMIT;
