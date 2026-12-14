import { NextResponse } from "next/server";
import { assistantApiUser } from "@/lib/access";
import { getAiSettings } from "@/lib/assistant/secrets";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const gate = await assistantApiUser();

  if (!gate.user) return gate.response;

  const settings = await getAiSettings();

  if (!settings.storeTranscripts) {
    return NextResponse.json({ stored: false });
  }

  let body: { role?: unknown; text?: unknown };

  try {
    body = (await request.json()) as { role?: unknown; text?: unknown };
  } catch {
    return NextResponse.json({ stored: false }, { status: 400 });
  }

  const role = body.role === "assistant" ? "assistant" : body.role === "user" ? "user" : "";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 4000) : "";

  if (!role || !text) return NextResponse.json({ stored: false }, { status: 400 });

  await prisma.aiTranscript.create({ data: { role, text } });

  return NextResponse.json({ stored: true });
}
