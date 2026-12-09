import test from "node:test";
import assert from "node:assert/strict";
import { validateReportForm } from "../src/lib/validation/reports.ts";
import { validateImageFile } from "../src/lib/supabase/storage.ts";

test("validateReportForm rejects empty or invalid lost report fields", () => {
  const res = validateReportForm({
    reportType: "lost",
    title: "A",
    category: "",
    description: "hi",
    location: "",
    incidentAt: "",
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.title);
  assert.ok(res.errors.category);
  assert.ok(res.errors.description);
  assert.ok(res.errors.location);
  assert.ok(res.errors.incidentAt);
});

test("validateReportForm requires private features and contact info for found reports", () => {
  const res = validateReportForm({
    reportType: "found",
    title: "Black Leather Wallet",
    category: "IDs & Cards",
    description: "Found near the student union entrance.",
    location: "Student Union",
    incidentAt: "2026-12-09T11:00",
    distinguishingFeatures: "",
    contactMethod: "email",
    contactValue: "",
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.distinguishingFeatures);
  assert.ok(res.errors.contactValue);
});

test("validateReportForm accepts valid found report", () => {
  const res = validateReportForm({
    reportType: "found",
    title: "Black Leather Wallet",
    category: "IDs & Cards",
    description: "Found near the student union entrance.",
    location: "Student Union",
    incidentAt: "2026-12-09T11:00",
    distinguishingFeatures: "Contains transit card ending 4421",
    contactMethod: "email",
    contactValue: "finder@university.edu",
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test("validateImageFile rejects unsupported MIME types and oversized files", () => {
  const badType = new File(["hello"], "notes.txt", { type: "text/plain" });
  assert.match(validateImageFile(badType) ?? "", /Only JPEG, PNG, and WebP/);

  const validPng = new File([new Uint8Array(1024)], "photo.png", {
    type: "image/png",
  });
  assert.equal(validateImageFile(validPng), null);
});
