import {
  checkAiRateLimit,
  GEMINI_MODEL,
  isGeminiConfigured,
} from "./config.ts";
import {
  runItemAnalysisAgent,
  type ItemAnalysisResult,
} from "./item-analysis-agent.ts";
import { runMatchingAgent } from "./matching-agent.ts";
import {
  runVerificationSupportAgent,
  type VerificationQuestionsResult,
} from "./verification-agent.ts";
import type {
  ItemAiAnalysis,
  MatchCandidate,
  PublicItem,
} from "../../types/findback.ts";

export function getAiCapabilitiesStatus() {
  return {
    geminiConfigured: isGeminiConfigured(),
    model: GEMINI_MODEL,
  };
}

export async function orchestrateItemAnalysis(params: {
  userId: string;
  base64Image: string;
  mimeType: string;
  hintTitle?: string;
}): Promise<ItemAnalysisResult> {
  const limit = checkAiRateLimit(`analyze:${params.userId}`, 10, 60_000);
  if (!limit.allowed) {
    return {
      status: "error",
      reason: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.`,
    };
  }

  return runItemAnalysisAgent({
    base64Image: params.base64Image,
    mimeType: params.mimeType,
    hintTitle: params.hintTitle,
  });
}

export function orchestrateMatching(params: {
  items: PublicItem[];
  analyses?: ItemAiAnalysis[];
}): MatchCandidate[] {
  const analysesByItemId = new Map<string, ItemAiAnalysis>();
  (params.analyses ?? []).forEach((a) => {
    analysesByItemId.set(a.item_id, a);
  });

  return runMatchingAgent({
    items: params.items,
    analysesByItemId,
  });
}

export async function orchestrateVerificationQuestions(params: {
  userId: string;
  itemTitle: string;
  category: string;
  privateFeatures: string;
}): Promise<VerificationQuestionsResult> {
  const limit = checkAiRateLimit(`verify-q:${params.userId}`, 10, 60_000);
  if (!limit.allowed) {
    return {
      status: "error",
      reason: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.`,
    };
  }

  return runVerificationSupportAgent({
    itemTitle: params.itemTitle,
    category: params.category,
    privateFeatures: params.privateFeatures,
  });
}
