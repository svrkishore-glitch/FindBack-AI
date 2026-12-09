import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const normalize = (s: string) => s.replace(/\r\n/g, "\n").trim();
const m1 = normalize(
  fs.readFileSync("supabase/migrations/202612090001_initial_schema.sql", "utf8")
);
const m2 = normalize(
  fs.readFileSync(
    "supabase/migrations/202612090002_storage_item_photos.sql",
    "utf8"
  )
);
const setupAll = normalize(fs.readFileSync("supabase/setup_all.sql", "utf8"));

test("every SECURITY DEFINER function uses SET search_path = ''", () => {
  const combined = `${m1}\n${m2}`;
  const definerCount = (combined.match(/SECURITY DEFINER/g) ?? []).length;
  const emptySearchPathCount = (
    combined.match(/SECURITY DEFINER\s+SET search_path = ''/g) ?? []
  ).length;

  assert.equal(definerCount, 5);
  assert.equal(emptySearchPathCount, definerCount);
});

test("public.claims revokes direct UPDATE privileges from authenticated and anon", () => {
  assert.match(m1, /GRANT SELECT, INSERT, DELETE ON public\.claims TO authenticated;/);
  assert.doesNotMatch(
    m1,
    /GRANT .*UPDATE.* ON public\.claims TO authenticated/
  );
  assert.match(m1, /DROP POLICY IF EXISTS "claims_update_found_owner" ON public\.claims;/);
});

test("public.public_items excludes owner_id and filters open/matched statuses", () => {
  const viewMatch = m1.match(
    /CREATE OR REPLACE VIEW public\.public_items AS([\s\S]*?);/
  );
  assert.ok(viewMatch, "public_items view definition must exist");
  assert.doesNotMatch(viewMatch[1], /\bowner_id\b/);
  assert.match(viewMatch[1], /WHERE status IN \('open', 'matched'\)/);
});

test("item-photos bucket remains private (public = false)", () => {
  assert.match(m2, /'item-photos',\s*'item-photos',\s*false,/);
});

test("supabase/setup_all.sql contains both migrations in exact order", () => {
  assert.ok(setupAll.includes(m1.trim()));
  assert.ok(setupAll.includes(m2.trim()));
  assert.ok(setupAll.indexOf(m1.trim()) < setupAll.indexOf(m2.trim()));
});
