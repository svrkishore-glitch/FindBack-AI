import {
  createGeminiClient,
  GEMINI_MODEL,
  withGeminiRetry,
} from "./config.ts";
import type { VerificationQuestionItem } from "../../types/findback.ts";

export type VerificationQuestionsResult =
  | {
      status: "ok";
      model: string;
      questions: VerificationQuestionItem[];
    }
  | {
      status: "unavailable";
      reason: string;
    }
  | {
      status: "error";
      reason: string;
    };

export function validateVerificationQuestions(
  raw: unknown
): VerificationQuestionItem[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned = raw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object"
    )
    .map((item) => ({
      question:
        typeof item.question === "string" ? item.question.trim().slice(0, 240) : "",
      purpose:
        typeof item.purpose === "string" ? item.purpose.trim().slice(0, 160) : "",
    }))
    .filter((item) => item.question.length >= 8 && item.purpose.length >= 4)
    .slice(0, 4);

  return cleaned.length > 0 ? cleaned : null;
}

export async function runVerificationSupportAgent(params: {
  itemTitle: string;
  category: string;
  privateFeatures: string;
}): Promise<VerificationQuestionsResult> {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: "unavailable",
      reason:
        "Gemini API key is not configured on the server. Verification questions require manual entry.",
    };
  }

  if (params.privateFeatures.trim().length < 3) {
    return {
      status: "error",
      reason: "Private distinguishing features are required to generate questions.",
    };
  }

  try {
    const response = await withGeminiRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        store: false,
        input: [
          {
            type: "text",
            text: [
              "You are the FindBack AI Verification Support Agent.",
              "Generate 2 to 3 open-ended ownership verification questions for a claimant based on the finder's private distinguishing notes.",
              "CRITICAL SECURITY RULE: NEVER reveal, quote, or hint at the private answer inside the question text.",
              `Item title: ${params.itemTitle}`,
              `Category: ${params.category}`,
              `Finder private notes (DO NOT LEAK): ${params.privateFeatures}`,
            ].join("\n"),
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                purpose: { type: "string" },
              },
              required: ["question", "purpose"],
            },
          },
        },
      })
    );

    const rawText = response.output_text;
    if (!rawText) {
      return { status: "error", reason: "Gemini returned an empty response." };
    }

    const parsed = JSON.parse(rawText) as unknown;
    const validated = validateVerificationQuestions(parsed);
    if (!validated) {
      return {
        status: "error",
        reason: "Verification questions failed schema validation.",
      };
    }

    return {
      status: "ok",
      model: GEMINI_MODEL,
      questions: validated,
    };
  } catch (err) {
    return {
      status: "error",
      reason:
        err instanceof Error
          ? err.message
          : "Verification question generation failed.",
    };
  }
}
