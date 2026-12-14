import { NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth";
import { openAiVoiceProvider } from "@/lib/assistant/openai-live";
import { assistantPreferences, resolveApiKey } from "@/lib/assistant/secrets";
import { isLiveModel, isVoice } from "@/lib/assistant/catalog";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  if (!(await sessionUserId())) {
    return NextResponse.json({ error: "auth" }, { status: 401 });
  }

  let body: { sdp?: unknown };

  try {
    body = (await request.json()) as { sdp?: unknown };
  } catch {
    return NextResponse.json({ error: "sdp" }, { status: 400 });
  }

  const sdp = typeof body.sdp === "string" ? body.sdp : "";

  if (!sdp.trim() || sdp.length > 65_536) {
    return NextResponse.json({ error: "sdp" }, { status: 400 });
  }

  const key = await resolveApiKey();

  if (!key) return NextResponse.json({ error: "key" }, { status: 409 });

  const prefs = await assistantPreferences();
  const locale = await getLocale();
  const result = await openAiVoiceProvider.createSession({
    apiKey: key.key,
    sdp,
    model: isLiveModel(prefs.model) ? prefs.model : "gpt-live-1.1",
    voice: isVoice(prefs.voice) ? prefs.voice : "brise",
    responsesModel: prefs.responsesModel,
    locale,
  });

  if (!result.ok) {
    console.error("Live session creation failed", result.status);
    return NextResponse.json({ error: "upstream", status: result.status }, { status: 502 });
  }

  return NextResponse.json({ sdp: result.sdp, sessionId: result.sessionId });
}
