import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/access";
import { executeTool } from "@/lib/assistant/execute";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  const denied = await denyUnlessAdmin();

  if (denied) return denied;

  let body: { name?: unknown; arguments?: unknown };

  try {
    body = (await request.json()) as { name?: unknown; arguments?: unknown };
  } catch {
    return NextResponse.json({ status: "error", summary: "invalid" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name : "";
  let args: unknown = body.arguments;

  if (typeof args === "string") {
    try {
      args = JSON.parse(args) as unknown;
    } catch {
      args = {};
    }
  }

  const locale = await getLocale();
  const result = await executeTool(name, args, locale);

  return NextResponse.json(result);
}
