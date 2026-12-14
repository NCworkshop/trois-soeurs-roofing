import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/access";
import { confirmPending } from "@/lib/assistant/execute";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  const denied = await denyUnlessAdmin();

  if (denied) return denied;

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
