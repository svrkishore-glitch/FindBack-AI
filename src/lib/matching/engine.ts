import type { MatchCandidate, PublicItem } from "@/types/findback";

export interface MatchingWeights {
  category: number;
  description: number;
  location: number;
  time: number;
}

export interface MatchingConfig {
  weights: MatchingWeights;
  minScore: number;
  maxResults: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  weights: {
    category: 0.25,
    description: 0.35,
    location: 0.2,
    time: 0.2,
  },
  minScore: 25,
  maxResults: 25,
};

const STOPWORDS = new Set([
  "the",
  "and",
  "with",
  "for",
  "from",
  "that",
  "this",
  "near",
  "around",
  "inside",
  "into",
  "lost",
  "found",
  "item",
  "small",
  "large",
  "color",
  "has",
  "have",
  "was",
  "were",
]);

const RELATED_CATEGORIES: Record<string, string[]> = {
  Electronics: ["Accessories"],
  Accessories: ["Electronics", "Bags", "Keys"],
  Bags: ["Accessories", "Documents"],
  "IDs & Cards": ["Documents", "Bags"],
  Documents: ["IDs & Cards", "Bags"],
  Keys: ["Accessories"],
  Other: [],
};

export function tokenizeText(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function computeTokenSimilarity(
  aText: string,
  bText: string
): { score: number; shared: string[] } {
  const tokensA = new Set(tokenizeText(aText));
  const tokensB = new Set(tokenizeText(bText));

  if (tokensA.size === 0 || tokensB.size === 0) {
    return { score: 0, shared: [] };
  }

  const shared: string[] = [];
  for (const t of tokensA) {
    if (tokensB.has(t)) shared.push(t);
  }

  if (shared.length === 0) {
    return { score: 0, shared: [] };
  }

  const unionSize = tokensA.size + tokensB.size - shared.length;
  const jaccard = shared.length / unionSize;
  const overlap = shared.length / Math.min(tokensA.size, tokensB.size);
  const blended = Math.round((jaccard * 0.45 + overlap * 0.55) * 100);

  return { score: Math.min(100, blended), shared };
}

function computeCategoryScore(
  lostCategory: string,
  foundCategory: string
): { score: number; reason: string } {
  if (lostCategory === foundCategory) {
    return { score: 100, reason: `Exact category match (${lostCategory})` };
  }
  const related = RELATED_CATEGORIES[lostCategory] ?? [];
  if (related.includes(foundCategory)) {
    return {
      score: 35,
      reason: `Related categories (${lostCategory} / ${foundCategory})`,
    };
  }
  return {
    score: 0,
    reason: `Different categories (${lostCategory} vs ${foundCategory})`,
  };
}

function computeTimeScore(
  lostIso: string,
  foundIso: string
): { score: number; reason: string } {
  const lostMs = Date.parse(lostIso);
  const foundMs = Date.parse(foundIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: 0, reason: "Timestamp unavailable for comparison" };
  }

  const diffHours = Math.abs(foundMs - lostMs) / (1000 * 60 * 60);
  const roundedHours = Math.round(diffHours * 10) / 10;

  if (diffHours <= 2) {
    return { score: 100, reason: `Within ${roundedHours} hours of each other` };
  }
  if (diffHours <= 12) {
    return { score: 85, reason: `Within ${roundedHours} hours of each other` };
  }
  if (diffHours <= 24) {
    return { score: 70, reason: `Within ${roundedHours} hours (~1 day)` };
  }
  if (diffHours <= 72) {
    return { score: 45, reason: `${Math.round(diffHours / 24 * 10) / 10} days apart` };
  }
  if (diffHours <= 168) {
    return { score: 20, reason: `${Math.round(diffHours / 24)} days apart` };
  }
  return { score: 5, reason: `More than 7 days apart` };
}

export function scoreLostFoundPair(
  lostItem: PublicItem,
  foundItem: PublicItem,
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG
): MatchCandidate | null {
  if (lostItem.report_type !== "lost" || foundItem.report_type !== "found") {
    return null;
  }

  const cat = computeCategoryScore(lostItem.category, foundItem.category);
  const desc = computeTokenSimilarity(
    `${lostItem.title} ${lostItem.description}`,
    `${foundItem.title} ${foundItem.description}`
  );
  const loc = computeTokenSimilarity(lostItem.location, foundItem.location);
  const time = computeTimeScore(lostItem.incident_at, foundItem.incident_at);

  const weighted = Math.round(
    cat.score * config.weights.category +
      desc.score * config.weights.description +
      loc.score * config.weights.location +
      time.score * config.weights.time
  );

  if (weighted < config.minScore) {
    return null;
  }

  const descReason =
    desc.shared.length > 0
      ? `Shared keywords: ${desc.shared.slice(0, 6).join(", ")}`
      : "No overlapping description keywords";

  const locReason =
    loc.shared.length > 0
      ? `Shared location terms: ${loc.shared.slice(0, 5).join(", ")}`
      : "Different reported locations";

  const reasons: string[] = [];
  if (cat.score === 100) reasons.push(`same category (${lostItem.category})`);
  if (desc.shared.length > 0) {
    reasons.push(`matching terms (${desc.shared.slice(0, 4).join(", ")})`);
  }
  if (loc.shared.length > 0) {
    reasons.push(`location overlap (${loc.shared.slice(0, 3).join(", ")})`);
  }
  if (time.score >= 70) {
    reasons.push(time.reason.toLowerCase());
  }

  const explanation =
    reasons.length > 0
      ? `Matched based on ${reasons.join("; ")}. Deterministic score only — requires human ownership verification.`
      : `Combined metadata score (${weighted}%) met the review threshold. Requires human ownership verification.`;

  return {
    id: `${lostItem.id}__${foundItem.id}`,
    lostItem,
    foundItem,
    score: weighted,
    evidence: {
      categoryScore: cat.score,
      categoryReason: cat.reason,
      descriptionScore: desc.score,
      descriptionReason: descReason,
      locationScore: loc.score,
      locationReason: locReason,
      timeScore: time.score,
      timeReason: time.reason,
    },
    explanation,
    visualSimilarityNote:
      "Visual image similarity is not evaluated yet (no vision model configured).",
  };
}

export function generateDeterministicMatches(
  items: PublicItem[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG
): MatchCandidate[] {
  const lostItems = items.filter(
    (item) =>
      item.report_type === "lost" &&
      (item.status === "open" || item.status === "matched")
  );
  const foundItems = items.filter(
    (item) =>
      item.report_type === "found" &&
      (item.status === "open" || item.status === "matched")
  );

  const matches: MatchCandidate[] = [];

  for (const lost of lostItems) {
    for (const found of foundItems) {
      const candidate = scoreLostFoundPair(lost, found, config);
      if (candidate) {
        matches.push(candidate);
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, config.maxResults);
}
