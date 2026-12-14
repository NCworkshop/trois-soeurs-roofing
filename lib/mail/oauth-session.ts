import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cookieSecure, currentUser } from "@/lib/auth";
import { BASE_PATH } from "@/lib/base-path";
import { canUseOffice } from "@/lib/crew/roles";
import { appUrl } from "./oauth";

export const OAUTH_STATE_COOKIE = "tc_oauth_state";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure(),
    path: BASE_PATH,
    maxAge,
  };
}

export function newOAuthState(): string {
  return randomBytes(24).toString("base64url");
}

export function statesMatch(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);

  if (a.length === 0 || a.length !== b.length) return false;

  return timingSafeEqual(a, b);
}

export async function requireSessionRedirect(request: Request): Promise<NextResponse | null> {
  const user = await currentUser();

  if (!user) return NextResponse.redirect(appUrl(request, "/login"));
  if (!canUseOffice(user.role)) return NextResponse.redirect(appUrl(request, "/dashboard"));

  return null;
}

export function redirectWithState(request: Request, location: string, state: string): NextResponse {
  const response = NextResponse.redirect(location);
  response.cookies.set(OAUTH_STATE_COOKIE, state, cookieOptions(60 * 10));
  return response;
}

export function redirectToSettings(request: Request, code: string): NextResponse {
  const response = NextResponse.redirect(appUrl(request, "/reglages", { courriel: code }));
  response.cookies.set(OAUTH_STATE_COOKIE, "", cookieOptions(0));
  return response;
}

export async function readOAuthState(): Promise<string> {
  const jar = await cookies();
  return jar.get(OAUTH_STATE_COOKIE)?.value ?? "";
}
