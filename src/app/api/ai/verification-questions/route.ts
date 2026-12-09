import { NextResponse } from "next/server";
import { orchestrateVerificationQuestions } from "@/lib/ai/orchestrator";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    .select("id, owner_id, report_type, title, category")
    .eq("id", itemId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (itemError || !item || item.report_type !== "found") {
    return NextResponse.json(
      { error: "Found item not found or unauthorized" },
      { status: 404 }
    );
  }

  const { data: priv, error: privError } = await supabase
    .from("item_private_details")
    .select("distinguishing_features")
    .eq("item_id", item.id)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (privError || !priv) {
    return NextResponse.json(
      { error: "Private distinguishing features not found." },
      { status: 404 }
    );
  }

  const result = await orchestrateVerificationQuestions({
    userId: user.id,
    itemTitle: item.title,
    category: item.category,
    privateFeatures: priv.distinguishing_features,
  });

  if (result.status !== "ok") {
    return NextResponse.json(result, { status: 200 });
  }

  const { error: saveError } = await supabase
    .from("item_verification_questions")
    .upsert(
      {
        item_id: item.id,
        owner_id: user.id,
        model_name: result.model,
        questions: result.questions,
      },
      { onConflict: "item_id" }
    );

  if (saveError) {
    return NextResponse.json({ error: saveError.message }, { status: 500 });
  }

  return NextResponse.json(result);
}
