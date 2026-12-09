import test from "node:test";
import assert from "node:assert/strict";
import {
  generateDeterministicMatches,
  scoreLostFoundPair,
} from "../src/lib/matching/engine.ts";
import type { PublicItem } from "../src/types/findback.ts";

const baseLost: PublicItem = {
  id: "lost-1",
  report_type: "lost",
  title: "Sony WH-1000XM5 Headphones",
  category: "Electronics",
  description: "Matte black over-ear headphones inside charcoal zip case",
  location: "Central Library 3rd Floor",
  incident_at: "2026-12-09T10:00:00.000Z",
  image_path: null,
  status: "open",
  created_at: "2026-12-09T10:05:00.000Z",
  updated_at: "2026-12-09T10:05:00.000Z",
};

const matchingFound: PublicItem = {
  id: "found-1",
  report_type: "found",
  title: "Black Over-Ear Sony Headphones",
  category: "Electronics",
  description: "Over-ear headphones in charcoal zip case found on desk",
  location: "Central Library Desk 3B",
  incident_at: "2026-12-09T10:45:00.000Z",
  image_path: null,
  status: "open",
  created_at: "2026-12-09T10:50:00.000Z",
  updated_at: "2026-12-09T10:50:00.000Z",
};

const unrelatedFound: PublicItem = {
  id: "found-2",
  report_type: "found",
  title: "Brass Keychain",
  category: "Keys",
  description: "Two silver keys on a ring",
  location: "Recreation Center Court 2",
  incident_at: "2026-11-20T09:00:00.000Z",
  image_path: null,
  status: "open",
  created_at: "2026-11-20T09:10:00.000Z",
  updated_at: "2026-11-20T09:10:00.000Z",
};

test("scoreLostFoundPair never matches reports of the same type", () => {
  assert.equal(scoreLostFoundPair(baseLost, baseLost), null);
  assert.equal(scoreLostFoundPair(matchingFound, matchingFound), null);
});

test("scoreLostFoundPair scores strong lost/found match deterministically", () => {
  const result = scoreLostFoundPair(baseLost, matchingFound);
  assert.ok(result);
  assert.ok(result.score >= 70, `Expected score >= 70, got ${result.score}`);
  assert.equal(result.evidence.categoryScore, 100);
  assert.equal(result.evidence.timeScore, 100);
  assert.match(result.visualSimilarityNote, /not evaluated yet/i);
});

test("generateDeterministicMatches filters weak pairs and sorts descending", () => {
  const matches = generateDeterministicMatches([
    baseLost,
    matchingFound,
    unrelatedFound,
  ]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].foundItem.id, "found-1");
});
