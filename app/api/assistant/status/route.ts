import { NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth";
import { assistantPreferences } from "@/lib/assistant/secrets";

export async function GET() {
  if (!(await sessionUserId())) {
    return NextResponse.json({ error: "auth" }, { status: 401 });
  }

  const prefs = await assistantPreferences();

  return NextResponse.json({
    ready: prefs.source !== "none",
    source: prefs.source,
    model: prefs.model,
    voice: prefs.voice,
    storeTranscripts: prefs.storeTranscripts,
  });
}
