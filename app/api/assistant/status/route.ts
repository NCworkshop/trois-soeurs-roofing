import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/access";
import { assistantPreferences } from "@/lib/assistant/secrets";

export async function GET() {
  const denied = await denyUnlessAdmin();

  if (denied) return denied;

  const prefs = await assistantPreferences();

  return NextResponse.json({
    ready: prefs.source !== "none",
    source: prefs.source,
    model: prefs.model,
    voice: prefs.voice,
    storeTranscripts: prefs.storeTranscripts,
  });
}
