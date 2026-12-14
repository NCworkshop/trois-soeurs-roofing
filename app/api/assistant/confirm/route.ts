import { NextResponse } from "next/server";
import { sessionUserId } from "@/lib/auth";
import { confirmPending } from "@/lib/assistant/execute";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  if (!(await sessionUserId())) {
    return NextResponse.json({ error: "auth" }, { status: 401 });
  }

  let body: { confirmationId?: unknown };

  try {
    body = (await request.json()) as { confirmationId?: unknown };
  } catch {
    return NextResponse.json({ status: "error" }, { status: 400 });
  }

  const confirmationId = typeof body.confirmationId === "string" ? body.confirmationId : "";
  const locale = await getLocale();
  const result = await confirmPending(confirmationId, locale);

  return NextResponse.json(result);
}
