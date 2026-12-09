import {
  DEFAULT_MATCHING_CONFIG,
  scoreLostFoundPair,
  tokenizeText,
} from "../matching/engine.ts";
import type {
  ItemAiAnalysis,
  MatchCandidate,
  PublicItem,
} from "../../types/findback.ts";

function computeVisualAttributeOverlap(
  lostAnalysis: ItemAiAnalysis,
  foundAnalysis: ItemAiAnalysis
): { score: number; reason: string } {
  const lostTokens = new Set([
    ...tokenizeText(lostAnalysis.object_type),
    ...lostAnalysis.dominant_colors.flatMap((c) => tokenizeText(c)),
    ...(lostAnalysis.brand_model ? tokenizeText(lostAnalysis.brand_model) : []),
    ...lostAnalysis.distinctive_features.flatMap((f) => tokenizeText(f)),
  ]);

  const foundTokens = new Set([
    ...tokenizeText(foundAnalysis.object_type),
    ...foundAnalysis.dominant_colors.flatMap((c) => tokenizeText(c)),
    ...(foundAnalysis.brand_model ? tokenizeText(foundAnalysis.brand_model) : []),
    ...foundAnalysis.distinctive_features.flatMap((f) => tokenizeText(f)),
  ]);

  if (lostTokens.size === 0 || foundTokens.size === 0) {
    return { score: 0, reason: "Insufficient extracted visual attributes." };
  }

  const shared: string[] = [];
  for (const t of lostTokens) {
    if (foundTokens.has(t)) shared.push(t);
  }

  if (shared.length === 0) {
    return {
      score: 0,
      reason: "No overlapping AI-extracted visual attributes.",
    };
  }

  const union = lostTokens.size + foundTokens.size - shared.length;
  const jaccard = shared.length / union;
  const overlap = shared.length / Math.min(lostTokens.size, foundTokens.size);
  const score = Math.min(100, Math.round((jaccard * 0.45 + overlap * 0.55) * 100));

  return {
    score,
    reason: `Shared visual attributes: ${shared.slice(0, 6).join(", ")}`,
  };
}

export function runMatchingAgent(params: {
  items: PublicItem[];
  analysesByItemId?: Map<string, ItemAiAnalysis>;
}): MatchCandidate[] {
  const { items, analysesByItemId } = params;
  const lostItems = items.filter(
    (i) => i.report_type === "lost" && (i.status === "open" || i.status === "matched")
  );
  const foundItems = items.filter(
    (i) => i.report_type === "found" && (i.status === "open" || i.status === "matched")
  );

  const results: MatchCandidate[] = [];

  for (const lost of lostItems) {
    for (const found of foundItems) {
      const base = scoreLostFoundPair(lost, found, {
        ...DEFAULT_MATCHING_CONFIG,
        minScore: 15,
      });
      if (!base) continue;

      const lostAnalysis = analysesByItemId?.get(lost.id);
      const foundAnalysis = analysesByItemId?.get(found.id);

      if (lostAnalysis && foundAnalysis) {
        const visual = computeVisualAttributeOverlap(lostAnalysis, foundAnalysis);
        const combinedScore = Math.round(
          base.evidence.categoryScore * 0.2 +
            base.evidence.descriptionScore * 0.3 +
            base.evidence.locationScore * 0.15 +
            base.evidence.timeScore * 0.15 +
            visual.score * 0.2
        );

        if (combinedScore < DEFAULT_MATCHING_CONFIG.minScore) {
          continue;
        }

        results.push({
          ...base,
          score: combinedScore,
          mode: "ai_assisted",
          evidence: {
            ...base.evidence,
            visualScore: visual.score,
            visualReason: visual.reason,
          },
          visualSimilarityNote: `AI-extracted visual attribute comparison (${lostAnalysis.model_name}): ${visual.reason}`,
          explanation: `${base.explanation} Visual attributes (${visual.score}%): ${visual.reason}.`,
        });
      } else {
        if (base.score < DEFAULT_MATCHING_CONFIG.minScore) {
          continue;
        }
        results.push({
          ...base,
          mode: "deterministic_fallback",
          visualSimilarityNote:
            "Deterministic metadata fallback (AI image analysis unavailable for one or both items).",
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, DEFAULT_MATCHING_CONFIG.maxResults);
}
