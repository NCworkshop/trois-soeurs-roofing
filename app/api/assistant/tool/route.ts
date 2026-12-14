import { NextResponse } from "next/server";
import { assistantApiUser } from "@/lib/access";
import { executeTool } from "@/lib/assistant/execute";
import { getLocale } from "@/lib/i18n/server";

export async function POST(request: Request) {
  const gate = await assistantApiUser();

  if (!gate.user) return gate.response;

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
  const result = await executeTool(name, args, locale, { id: gate.user.id, role: gate.user.role });

  return NextResponse.json(result);
}
