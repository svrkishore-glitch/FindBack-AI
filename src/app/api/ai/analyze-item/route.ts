import { NextResponse } from "next/server";
import { orchestrateItemAnalysis } from "@/lib/ai/orchestrator";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ITEM_PHOTOS_BUCKET, MAX_IMAGE_BYTES } from "@/lib/supabase/storage";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: { itemId?: string };
  try {
    body = (await request.json()) as { itemId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const itemId = body.itemId?.trim();
  if (!itemId) {
    return NextResponse.json({ error: "itemId is required" }, { status: 400 });
  }

  const { data: item, error: itemError } = await supabase
    .from("items")
    .select("id, owner_id, title, image_path")
    .eq("id", itemId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (itemError || !item) {
    return NextResponse.json(
      { error: "Item not found or unauthorized" },
      { status: 404 }
    );
  }

  if (!item.image_path) {
    return NextResponse.json(
      { status: "unavailable", reason: "No photograph attached to this report." },
      { status: 200 }
    );
  }

  const { data: blob, error: downloadError } = await supabase.storage
    .from(ITEM_PHOTOS_BUCKET)
    .download(item.image_path);

  if (downloadError || !blob) {
    return NextResponse.json(
      { error: downloadError?.message ?? "Unable to read item photograph." },
      { status: 500 }
    );
  }

  if (blob.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Stored image exceeds maximum size." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const base64Image = buffer.toString("base64");
  const mimeType = blob.type || "image/jpeg";

  const result = await orchestrateItemAnalysis({
    userId: user.id,
    base64Image,
    mimeType,
    hintTitle: item.title,
  });

  if (result.status !== "ok") {
    return NextResponse.json(result, { status: 200 });
  }

  const { error: saveError } = await supabase
    .from("item_ai_analyses")
    .upsert(
      {
        item_id: item.id,
        owner_id: user.id,
        model_name: result.model,
        detected_category: result.analysis.detected_category,
        object_type: result.analysis.object_type,
        dominant_colors: result.analysis.dominant_colors,
        brand_model: result.analysis.brand_model,
        distinctive_features: result.analysis.distinctive_features,
        summary: result.analysis.summary,
      },
      { onConflict: "item_id" }
    );

  if (saveError) {
    return NextResponse.json({ error: saveError.message }, { status: 500 });
  }

  return NextResponse.json(result);
}
