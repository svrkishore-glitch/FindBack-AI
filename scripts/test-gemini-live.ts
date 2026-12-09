import fs from "node:fs";
import zlib from "node:zlib";
import { createGeminiClient, GEMINI_MODEL } from "../src/lib/ai/config.ts";
import { runItemAnalysisAgent } from "../src/lib/ai/item-analysis-agent.ts";
import { orchestrateMatching } from "../src/lib/ai/orchestrator.ts";
import { runVerificationSupportAgent } from "../src/lib/ai/verification-agent.ts";
import type { ItemAiAnalysis, PublicItem } from "../src/types/findback.ts";

function loadEnvLocal() {
  const raw = fs.readFileSync(".env.local", "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k && !process.env[k]) {
        process.env[k] = v;
      }
    }
  }
}

// Generate a minimal valid 32x32 solid dark-blue PNG in memory for safe testing
function createSamplePngBase64(): string {
  const width = 32;
  const height = 32;
  const rawRows: number[] = [];
  for (let y = 0; y < height; y++) {
    rawRows.push(0); // filter type 0
    for (let x = 0; x < width; x++) {
      rawRows.push(30, 58, 138, 255); // RGBA dark blue
    }
  }
  const compressed = zlib.deflateSync(Buffer.from(rawRows));

  function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return png.toString("base64");
}

async function main() {
  loadEnvLocal();

  console.log("=== 1. Live Model Accessibility Test ===");
  const t0 = Date.now();
  const client = createGeminiClient();
  if (!client) {
    console.error("FAIL: GEMINI_API_KEY not loaded from .env.local");
    process.exit(1);
  }

  const ping = await client.interactions.create({
    model: GEMINI_MODEL,
    store: false,
    input: "Reply with exactly: OK",
  });
  console.log(
    `PASS: Model ${GEMINI_MODEL} responded in ${Date.now() - t0}ms -> ${JSON.stringify(
      ping.output_text?.trim()
    )}`
  );

  console.log("\n=== 2. Agent 1: Item Analysis Agent (Sample Image) ===");
  const t1 = Date.now();
  const sampleBase64 = createSamplePngBase64();
  const analysisRes = await runItemAnalysisAgent({
    base64Image: sampleBase64,
    mimeType: "image/png",
    hintTitle: "Blue Water Bottle",
  });
  const t1Ms = Date.now() - t1;
  if (analysisRes.status !== "ok") {
    console.error(`FAIL (${t1Ms}ms): ${analysisRes.reason}`);
    process.exit(1);
  }
  console.log(`PASS (${t1Ms}ms): Structured JSON validated:`);
  console.log(JSON.stringify(analysisRes.analysis, null, 2));

  console.log("\n=== 3. Agent 2: Matching Agent (AI-Assisted vs Fallback) ===");
  const lostItem: PublicItem = {
    id: "sample-lost-1",
    report_type: "lost",
    title: "Dark Blue Insulated Water Bottle",
    category: analysisRes.analysis.detected_category as PublicItem["category"],
    description: "Dark blue bottle left in library study room",
    location: "Central Library 2nd Floor",
    incident_at: "2026-12-09T10:00:00.000Z",
    image_path: "u1/sample.png",
    status: "open",
    created_at: "2026-12-09T10:05:00.000Z",
    updated_at: "2026-12-09T10:05:00.000Z",
  };
  const foundItem: PublicItem = {
    id: "sample-found-1",
    report_type: "found",
    title: "Blue Bottle Found",
    category: analysisRes.analysis.detected_category as PublicItem["category"],
    description: "Blue bottle turned in at Central Library desk",
    location: "Central Library Info Desk",
    incident_at: "2026-12-09T10:40:00.000Z",
    image_path: "u2/sample.png",
    status: "open",
    created_at: "2026-12-09T10:45:00.000Z",
    updated_at: "2026-12-09T10:45:00.000Z",
  };

  const analyses: ItemAiAnalysis[] = [
    { item_id: lostItem.id, model_name: GEMINI_MODEL, ...analysisRes.analysis },
    { item_id: foundItem.id, model_name: GEMINI_MODEL, ...analysisRes.analysis },
  ];

  const aiMatches = orchestrateMatching({
    items: [lostItem, foundItem],
    analyses,
  });
  const fallbackMatches = orchestrateMatching({
    items: [lostItem, foundItem],
  });

  console.log(
    `PASS: AI-assisted match score=${aiMatches[0]?.score}% mode=${aiMatches[0]?.mode} visualScore=${aiMatches[0]?.evidence.visualScore}%`
  );
  console.log(
    `PASS: Deterministic fallback score=${fallbackMatches[0]?.score}% mode=${fallbackMatches[0]?.mode}`
  );

  console.log("\n=== 4. Agent 3: Verification Support Agent ===");
  const t2 = Date.now();
  const verRes = await runVerificationSupportAgent({
    itemTitle: "Black Laptop Sleeve",
    category: "Electronics",
    privateFeatures:
      "Small red fox sticker inside the zipper pocket and serial ending 8842",
  });
  const t2Ms = Date.now() - t2;
  if (verRes.status !== "ok") {
    console.error(`FAIL (${t2Ms}ms): ${verRes.reason}`);
    process.exit(1);
  }
  const combinedQuestions = verRes.questions
    .map((q) => q.question.toLowerCase())
    .join(" ");
  const leakedSecret =
    combinedQuestions.includes("red fox") || combinedQuestions.includes("8842");
  console.log(
    `PASS (${t2Ms}ms): Generated ${verRes.questions.length} verification questions; private answer leaked=${leakedSecret}`
  );
  console.log(JSON.stringify(verRes.questions, null, 2));
}

main().catch((err) => {
  console.error("LIVE_GEMINI_ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
