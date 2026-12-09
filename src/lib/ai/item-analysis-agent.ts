import {
  createGeminiClient,
  GEMINI_MODEL,
  withGeminiRetry,
} from "./config.ts";
import { ALLOWED_IMAGE_MIME_TYPES } from "../supabase/storage.ts";
import { ITEM_CATEGORIES } from "../validation/reports.ts";

export interface ItemAnalysisOutput {
  detected_category: string;
  object_type: string;
  dominant_colors: string[];
  brand_model: string | null;
  distinctive_features: string[];
  summary: string;
}

export type ItemAnalysisResult =
  | {
      status: "ok";
      model: string;
      analysis: ItemAnalysisOutput;
    }
  | {
      status: "unavailable";
      reason: string;
    }
  | {
      status: "error";
      reason: string;
    };

export function validateItemAnalysisJson(
  raw: unknown
): ItemAnalysisOutput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const detectedCategory =
    typeof obj.detected_category === "string" &&
    ITEM_CATEGORIES.includes(
      obj.detected_category as (typeof ITEM_CATEGORIES)[number]
    )
      ? obj.detected_category
      : "Other";

  const objectType =
    typeof obj.object_type === "string" && obj.object_type.trim().length > 0
      ? obj.object_type.trim().slice(0, 120)
      : null;

  if (!objectType) return null;

  const dominantColors = Array.isArray(obj.dominant_colors)
    ? obj.dominant_colors
        .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 40))
        .slice(0, 6)
    : [];

  const brandModel =
    typeof obj.brand_model === "string" && obj.brand_model.trim().length > 0
      ? obj.brand_model.trim().slice(0, 100)
      : null;

  const distinctiveFeatures = Array.isArray(obj.distinctive_features)
    ? obj.distinctive_features
        .filter((f): f is string => typeof f === "string" && f.trim().length > 0)
        .map((f) => f.trim().slice(0, 140))
        .slice(0, 8)
    : [];

  const summary =
    typeof obj.summary === "string"
      ? obj.summary.trim().slice(0, 400)
      : `${objectType}${dominantColors.length ? ` (${dominantColors.join(", ")})` : ""}`;

  return {
    detected_category: detectedCategory,
    object_type: objectType,
    dominant_colors: dominantColors,
    brand_model: brandModel,
    distinctive_features: distinctiveFeatures,
    summary,
  };
}

export async function runItemAnalysisAgent(params: {
  base64Image: string;
  mimeType: string;
  hintTitle?: string;
}): Promise<ItemAnalysisResult> {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      params.mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      status: "error",
      reason: "Unsupported image MIME type for analysis.",
    };
  }

  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: "unavailable",
      reason:
        "Gemini API key is not configured on the server. Visual analysis is unavailable.",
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
              "You are the FindBack AI Item Analysis Agent.",
              "Analyze this lost-or-found item photograph objectively.",
              `Allowed categories: ${ITEM_CATEGORIES.join(", ")}.`,
              "Do not guess brand/model if not clearly visible; set brand_model to null if uncertain.",
              params.hintTitle ? `Reporter title hint: ${params.hintTitle}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          },
          {
            type: "image",
            data: params.base64Image,
            mime_type: params.mimeType,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              detected_category: {
                type: "string",
                enum: ITEM_CATEGORIES,
              },
              object_type: { type: "string" },
              dominant_colors: {
                type: "array",
                items: { type: "string" },
              },
              brand_model: { type: ["string", "null"] },
              distinctive_features: {
                type: "array",
                items: { type: "string" },
              },
              summary: { type: "string" },
            },
            required: [
              "detected_category",
              "object_type",
              "dominant_colors",
              "brand_model",
              "distinctive_features",
              "summary",
            ],
          },
        },
      })
    );

    const rawText = response.output_text;
    if (!rawText) {
      return {
        status: "error",
        reason: "Gemini returned an empty response.",
      };
    }

    const parsed = JSON.parse(rawText) as unknown;
    const validated = validateItemAnalysisJson(parsed);
    if (!validated) {
      return {
        status: "error",
        reason: "Gemini output failed structured validation.",
      };
    }

    return {
      status: "ok",
      model: GEMINI_MODEL,
      analysis: validated,
    };
  } catch (err) {
    return {
      status: "error",
      reason:
        err instanceof Error ? err.message : "Item analysis request failed.",
    };
  }
}
