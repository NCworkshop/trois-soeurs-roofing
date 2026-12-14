import { NextResponse } from "next/server";
import { assistantApiUser } from "@/lib/access";
import { assistantPreferences } from "@/lib/assistant/secrets";

export async function GET() {
  const gate = await assistantApiUser();

  if (!gate.user) return gate.response;

  const prefs = await assistantPreferences();

  return NextResponse.json({
    ready: prefs.source !== "none",
    source: prefs.source,
    model: prefs.model,
    voice: prefs.voice,
    storeTranscripts: prefs.storeTranscripts,
  });
}
