import { NextResponse } from "next/server";
import { getAiCapabilitiesStatus } from "@/lib/ai/orchestrator";

export async function GET() {
  return NextResponse.json(getAiCapabilitiesStatus());
}
