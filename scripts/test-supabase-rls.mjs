import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  if (!fs.existsSync(".env.local")) {
    throw new Error(".env.local not found");
  }
  const lines = fs.readFileSync(".env.local", "utf8").trim().split(/\r?\n/);
  const env = {};
  for (const line of lines) {
    const idx = line.indexOf("=");
    if (idx > 0) {
      env[line.slice(0, idx)] = line.slice(idx + 1);
    }
  }
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    key: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

async function run() {
  const { url, key } = loadEnv();
  const anon = createClient(url, key, { auth: { persistSession: false } });

  console.log("=== 1. Invalid Login Test ===");
  const invalidLogin = await anon.auth.signInWithPassword({
    email: "nonexistent-user-test@example.com",
    password: "WrongPassword123!",
  });
  console.log(
    invalidLogin.error
      ? `PASS: Invalid login rejected (${invalidLogin.error.message})`
      : "FAIL: Invalid login unexpectedly succeeded"
  );

  console.log("\n=== 2. Schema / Migration Readiness Check ===");
  const schemaCheck = await anon.from("public_items").select("id").limit(1);
  if (schemaCheck.error && schemaCheck.error.code === "PGRST205") {
    console.log(
      "PENDING_MIGRATIONS: public_items view not found (PGRST205). Run supabase/setup_all.sql in Supabase Dashboard SQL Editor."
    );
    console.log(
      "BLOCKED_BY_MIGRATIONS: Anonymous public listing, private-data denial, cross-user RLS, direct claim-update denial, claim approval, contact disclosure, and private storage tests require supabase/setup_all.sql to be executed first."
    );
    return;
  }

  console.log("PASS: Anonymous public_items listing query succeeded.");

  const statsRpc = await anon.rpc("get_campus_stats");
  console.log(
    !statsRpc.error
      ? `PASS: get_campus_stats() succeeded (${JSON.stringify(statsRpc.data)})`
      : `FAIL: get_campus_stats() error (${statsRpc.error.message})`
  );

  const itemsCheck = await anon.from("items").select("id").limit(1);
  console.log(
    itemsCheck.error
      ? `PASS: Anonymous items base table denied (${itemsCheck.error.code || itemsCheck.error.message})`
      : "FAIL: Anonymous user could query items base table!"
  );

  const profilesCheck = await anon.from("profiles").select("id").limit(1);
  console.log(
    profilesCheck.error
      ? `PASS: Anonymous profiles denied (${profilesCheck.error.code || profilesCheck.error.message})`
      : "FAIL: Anonymous user could query profiles!"
  );

  const privCheck = await anon.from("item_private_details").select("id").limit(1);
  console.log(
    privCheck.error
      ? `PASS: Anonymous private_details denied (${privCheck.error.code || privCheck.error.message})`
      : "FAIL: Anonymous user could query item_private_details!"
  );

  const claimsCheck = await anon.from("claims").select("id").limit(1);
  console.log(
    claimsCheck.error
      ? `PASS: Anonymous claims denied (${claimsCheck.error.code || claimsCheck.error.message})`
      : "FAIL: Anonymous user could query claims!"
  );

  const anonStorage = await anon.storage
    .from("item-photos")
    .createSignedUrl("nonexistent/test.png", 60);
  console.log(
    anonStorage.error
      ? `PASS: Anonymous signed URL denied (${anonStorage.error.message})`
      : "FAIL: Anonymous user generated a signed URL!"
  );

  console.log("\n=== 3. Two-User Auth, Cross-User RLS, Claims & Storage Tests ===");
  const clientA = createClient(url, key, { auth: { persistSession: false } });
  const clientB = createClient(url, key, { auth: { persistSession: false } });

  const ts = Date.now();
  const emailA = `findback.test.a.${ts}@example.com`;
  const emailB = `findback.test.b.${ts}@example.com`;
  const password = "TestPassword123!";

  const regA = await clientA.auth.signUp({ email: emailA, password });
  const regB = await clientB.auth.signUp({ email: emailB, password });

  if (regA.error || regB.error) {
    console.log(
      `INFO: SignUp returned error (${regA.error?.message || regB.error?.message}).`
    );
    return;
  }

  if (!regA.data.session || !regB.data.session) {
    console.log(
      "INFO: Email confirmation is enabled in Supabase Auth; new test accounts require email confirmation before automated sign-in."
    );
    return;
  }

  // User B creates a found item + private details
  const { data: foundItem, error: foundErr } = await clientB
    .from("items")
    .insert({
      owner_id: regB.data.user.id,
      report_type: "found",
      title: "RLS Test Keychain",
      category: "Keys",
      description: "Brass keychain found near library",
      location: "Central Library",
      incident_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (foundErr) {
    console.log(`FAIL: User B could not insert found item (${foundErr.message})`);
    return;
  }

  await clientB.from("item_private_details").insert({
    item_id: foundItem.id,
    owner_id: regB.data.user.id,
    distinguishing_features: "Secret tag 9912",
    contact_method: "email",
    contact_value: "userb@university.edu",
  });

  // User A attempts to modify User B's report
  const { data: tamperData } = await clientA
    .from("items")
    .update({ title: "Hacked Title" })
    .eq("id", foundItem.id)
    .select();
  console.log(
    !tamperData || tamperData.length === 0
      ? "PASS: User A blocked from modifying User B's report."
      : "FAIL: User A modified User B's report!"
  );

  // User A attempts to read User B's private details
  const { data: privLeak } = await clientA
    .from("item_private_details")
    .select("*")
    .eq("item_id", foundItem.id);
  console.log(
    !privLeak || privLeak.length === 0
      ? "PASS: User A blocked from reading User B's private details."
      : "FAIL: User A read User B's private details!"
  );

  // User A submits claim
  const { data: claim } = await clientA
    .from("claims")
    .insert({
      found_item_id: foundItem.id,
      claimant_id: regA.data.user.id,
      proof_description: "It has tag 9912 on the brass ring",
      status: "pending",
    })
    .select()
    .single();

  // Direct UPDATE on claims must be denied even for User B
  const { error: directUpdateErr } = await clientB
    .from("claims")
    .update({ status: "approved" })
    .eq("id", claim.id);
  console.log(
    directUpdateErr
      ? `PASS: Direct claim-status UPDATE denied (${directUpdateErr.message})`
      : "FAIL: Direct claim-status UPDATE succeeded!"
  );

  // Unauthorized contact disclosure while pending
  const { data: pendingContact } = await clientA.rpc(
    "get_approved_claim_contact",
    { p_claim_id: claim.id }
  );
  console.log(
    !pendingContact || pendingContact.length === 0
      ? "PASS: Pending claim contact disclosure denied."
      : "FAIL: Pending claim exposed contact info!"
  );

  // User A attempts to approve their own claim via RPC
  const { error: selfApproveErr } = await clientA.rpc("review_claim", {
    p_claim_id: claim.id,
    p_decision: "approved",
  });
  console.log(
    selfApproveErr
      ? `PASS: User A blocked from approving own claim (${selfApproveErr.message})`
      : "FAIL: User A approved their own claim!"
  );

  // User B approves User A's claim via RPC
  const { error: ownerApproveErr } = await clientB.rpc("review_claim", {
    p_claim_id: claim.id,
    p_decision: "approved",
  });
  console.log(
    !ownerApproveErr
      ? "PASS: User B (found-item owner) approved claim via review_claim()."
      : `FAIL: Owner approval failed (${ownerApproveErr.message})`
  );

  // Repeated review must fail safely
  const { error: repeatErr } = await clientB.rpc("review_claim", {
    p_claim_id: claim.id,
    p_decision: "rejected",
  });
  console.log(
    repeatErr
      ? `PASS: Repeated review rejected (${repeatErr.message})`
      : "FAIL: Repeated review was allowed!"
  );

  // User A retrieves approved contact info
  const { data: contactData, error: contactErr } = await clientA.rpc(
    "get_approved_claim_contact",
    { p_claim_id: claim.id }
  );
  console.log(
    !contactErr && contactData && contactData.length === 1
      ? "PASS: Approved claimant retrieved contact info."
      : `FAIL: Contact disclosure failed (${contactErr?.message})`
  );

  // Authenticated Storage Upload & Signed-URL Access Test
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1,
    0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84,
    120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78,
    68, 174, 66, 96, 130,
  ]);
  const ownerPhotoPath = `${regB.data.user.id}/rls-test-${ts}.png`;

  const { error: uploadErr } = await clientB.storage
    .from("item-photos")
    .upload(ownerPhotoPath, pngBytes, { contentType: "image/png" });
  console.log(
    !uploadErr
      ? "PASS: Owner uploaded PNG to private item-photos bucket."
      : `FAIL: Owner upload failed (${uploadErr.message})`
  );

  const { error: crossUploadErr } = await clientA.storage
    .from("item-photos")
    .upload(`${regB.data.user.id}/forbidden-${ts}.png`, pngBytes, {
      contentType: "image/png",
    });
  console.log(
    crossUploadErr
      ? `PASS: Cross-user upload into another user's folder denied (${crossUploadErr.message})`
      : "FAIL: Cross-user upload into another user's folder succeeded!"
  );

  // Attach photo to a new open item owned by User B and verify signed URL access for User A
  const { data: photoItem } = await clientB
    .from("items")
    .insert({
      owner_id: regB.data.user.id,
      report_type: "found",
      title: "Photo Access Test Item",
      category: "Other",
      description: "Testing signed URL access for open public listing",
      location: "Science Hall",
      incident_at: new Date().toISOString(),
      image_path: ownerPhotoPath,
      status: "open",
    })
    .select()
    .single();

  if (photoItem) {
    const { data: signedForA, error: signedErrA } = await clientA.storage
      .from("item-photos")
      .createSignedUrl(ownerPhotoPath, 60);
    console.log(
      !signedErrA && signedForA?.signedUrl
        ? "PASS: Authenticated User A generated signed URL for open public listing photo."
        : `FAIL: Signed URL for open listing photo failed (${signedErrA?.message})`
    );
  }

  // Cleanup test objects/rows created by User B & User A
  await clientB.storage.from("item-photos").remove([ownerPhotoPath]);
  if (photoItem) await clientB.from("items").delete().eq("id", photoItem.id);
  await clientB.from("items").delete().eq("id", foundItem.id);

  // Login & Logout check
  await clientA.auth.signOut();
  const { data: afterLogout } = await clientA.auth.getSession();
  console.log(
    !afterLogout.session
      ? "PASS: Logout cleared session."
      : "FAIL: Session persisted after logout."
  );

  const relogin = await clientA.auth.signInWithPassword({ email: emailA, password });
  console.log(
    !relogin.error && relogin.data.session
      ? "PASS: Login with registered credentials succeeded."
      : `FAIL: Relogin failed (${relogin.error?.message})`
  );
  await clientA.auth.signOut();
}

run().catch((err) => {
  console.error("INTEGRATION_TEST_ERROR:", err.message);
  process.exit(1);
});
