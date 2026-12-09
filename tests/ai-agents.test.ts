import test from "node:test";
import assert from "node:assert/strict";
import { checkAiRateLimit, isGeminiConfigured } from "../src/lib/ai/config.ts";
import {
  runItemAnalysisAgent,
  validateItemAnalysisJson,
} from "../src/lib/ai/item-analysis-agent.ts";
import { validateVerificationQuestions } from "../src/lib/ai/verification-agent.ts";
import { orchestrateMatching } from "../src/lib/ai/orchestrator.ts";
import type { ItemAiAnalysis, PublicItem } from "../src/types/findback.ts";

test("validateItemAnalysisJson validates and sanitizes structured output", () => {
  const valid = validateItemAnalysisJson({
    detected_category: "Electronics",
    object_type: "Over-ear headphones",
    dominant_colors: ["black", "silver"],
    brand_model: "Sony WH-1000XM5",
    distinctive_features: ["charcoal hard zip case"],
    summary: "Matte black over-ear headphones in a charcoal case.",
  });
  assert.ok(valid);
  assert.equal(valid.detected_category, "Electronics");
  assert.equal(valid.brand_model, "Sony WH-1000XM5");

  assert.equal(validateItemAnalysisJson({}), null);
});

test("validateVerificationQuestions validates non-empty questions", () => {
  const valid = validateVerificationQuestions([
    {
      question: "What color is the sticker inside the carrying case?",
      purpose: "Confirm hidden case detail",
    },
  ]);
  assert.ok(valid);
  assert.equal(valid.length, 1);

  assert.equal(validateVerificationQuestions([{ question: "Hi" }]), null);
});

test("runItemAnalysisAgent returns unavailable honestly when GEMINI_API_KEY is unset", async () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    assert.equal(isGeminiConfigured(), false);
    const res = await runItemAnalysisAgent({
      base64Image: "AAAA",
      mimeType: "image/png",
    });
    assert.equal(res.status, "unavailable");
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
  }
});

test("orchestrateMatching uses ai_assisted mode when analyses exist and deterministic_fallback otherwise", () => {
  const lost: PublicItem = {
    id: "l1",
    report_type: "lost",
    title: "Black Headphones",
    category: "Electronics",
    description: "Over-ear headphones lost in library",
    location: "Central Library",
    incident_at: "2026-12-09T10:00:00.000Z",
    image_path: null,
    status: "open",
    created_at: "2026-12-09T10:05:00.000Z",
    updated_at: "2026-12-09T10:05:00.000Z",
  };
  const found: PublicItem = {
    id: "f1",
    report_type: "found",
    title: "Sony Headphones",
    category: "Electronics",
    description: "Black headphones found in library",
    location: "Central Library Desk",
    incident_at: "2026-12-09T10:30:00.000Z",
    image_path: null,
    status: "open",
    created_at: "2026-12-09T10:35:00.000Z",
    updated_at: "2026-12-09T10:35:00.000Z",
  };

  const fallback = orchestrateMatching({ items: [lost, found] });
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].mode, "deterministic_fallback");

  const analyses: ItemAiAnalysis[] = [
    {
      item_id: "l1",
      model_name: "gemini-4-hydrogen",
      detected_category: "Electronics",
      object_type: "headphones",
      dominant_colors: ["black"],
      brand_model: "Sony",
      distinctive_features: ["zip case"],
      summary: "Black Sony headphones",
    },
    {
      item_id: "f1",
      model_name: "gemini-4-hydrogen",
      detected_category: "Electronics",
      object_type: "headphones",
      dominant_colors: ["black"],
      brand_model: "Sony",
      distinctive_features: ["zip case"],
      summary: "Black Sony headphones",
    },
  ];

  const aiAssisted = orchestrateMatching({ items: [lost, found], analyses });
  assert.equal(aiAssisted.length, 1);
  assert.equal(aiAssisted[0].mode, "ai_assisted");
  assert.ok((aiAssisted[0].evidence.visualScore ?? 0) > 0);
});

test("checkAiRateLimit enforces sliding window cap", () => {
  const key = `test-user-${Date.now()}`;
  assert.equal(checkAiRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkAiRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkAiRateLimit(key, 2, 60_000).allowed, false);
});
