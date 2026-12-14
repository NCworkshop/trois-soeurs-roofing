import { NextResponse } from "next/server";
import { assistantApiUser } from "@/lib/access";
import { confirmPending } from "@/lib/assistant/execute";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  const gate = await assistantApiUser();

  if (!gate.user) return gate.response;

  let body: { confirmationId?: unknown };

  try {
    body = (await request.json()) as { confirmationId?: unknown };
  } catch {
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  const confirmationId = typeof body.confirmationId === "string" ? body.confirmationId : "";
  const locale = await getLocale();
  const result = await confirmPending(confirmationId, locale, { id: gate.user.id, role: gate.user.role });

  return NextResponse.json(result);
}
