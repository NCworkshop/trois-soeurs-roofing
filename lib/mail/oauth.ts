import { BASE_PATH } from "@/lib/base-path";
import { MailFailure } from "./errors";
import { microsoftTenant } from "./env";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
const MICROSOFT_SCOPE = "offline_access Mail.Read Mail.Send User.Read";

export function publicOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || new URL(request.url).host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || new URL(request.url).protocol.replace(":", "") || "https";

  return `${proto}://${host}`;
}

export function callbackUrl(request: Request, provider: "google" | "microsoft"): string {
  return `${publicOrigin(request)}${BASE_PATH}/api/courriel/${provider}/callback`;
}

export function appUrl(request: Request, pathname: string, query?: Record<string, string>): URL {
  const url = new URL(`${BASE_PATH}${pathname}`, publicOrigin(request));

  for (const [key, value] of Object.entries(query ?? {})) {
    url.searchParams.set(key, value);
  }

  return url;
}

export function googleAuthUrl(input: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GMAIL_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", input.state);

  return url.toString();
}

export function microsoftAuthUrl(input: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL(`https://login.microsoftonline.com/${encodeURIComponent(microsoftTenant())}/oauth2/v2.0/authorize`);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", MICROSOFT_SCOPE);
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("state", input.state);

  return url.toString();
}

type TokenBundle = {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
};

function expiresAt(body: Record<string, unknown>): Date {
  const seconds = typeof body.expires_in === "number" ? body.expires_in : 3600;
  return new Date(Date.now() + seconds * 1000);
}

async function tokenResponse(response: Response): Promise<Record<string, unknown>> {
  if (response.status === 401 || response.status === 400 || response.status === 403) {
    throw new MailFailure("auth");
  }

  if (!response.ok) throw new MailFailure("network");

  try {
    const body = (await response.json()) as Record<string, unknown>;

    if (typeof body.access_token !== "string" || !body.access_token) throw new MailFailure("auth");

    return body;
  } catch (error) {
    if (error instanceof MailFailure) throw error;
    throw new MailFailure("network");
  }
}

export async function exchangeGoogleCode(input: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenBundle> {
  const body = new URLSearchParams({
    code: input.code,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    redirect_uri: input.redirectUri,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const token = await tokenResponse(response);

  return {
    accessToken: String(token.access_token),
    refreshToken: typeof token.refresh_token === "string" ? token.refresh_token : "",
    expiresAt: expiresAt(token),
  };
}

export async function refreshGoogleToken(input: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenBundle> {
  const body = new URLSearchParams({
    refresh_token: input.refreshToken,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const token = await tokenResponse(response);

  return {
    accessToken: String(token.access_token),
    refreshToken: typeof token.refresh_token === "string" ? token.refresh_token : input.refreshToken,
    expiresAt: expiresAt(token),
  };
}

export async function exchangeMicrosoftCode(input: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenBundle> {
  const body = new URLSearchParams({
    code: input.code,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    redirect_uri: input.redirectUri,
    grant_type: "authorization_code",
    scope: MICROSOFT_SCOPE,
  });
  const response = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(microsoftTenant())}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const token = await tokenResponse(response);

  return {
    accessToken: String(token.access_token),
    refreshToken: typeof token.refresh_token === "string" ? token.refresh_token : "",
    expiresAt: expiresAt(token),
  };
}

export async function refreshMicrosoftToken(input: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<TokenBundle> {
  const body = new URLSearchParams({
    refresh_token: input.refreshToken,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    grant_type: "refresh_token",
    scope: MICROSOFT_SCOPE,
  });
  const response = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(microsoftTenant())}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const token = await tokenResponse(response);

  return {
    accessToken: String(token.access_token),
    refreshToken: typeof token.refresh_token === "string" ? token.refresh_token : input.refreshToken,
    expiresAt: expiresAt(token),
  };
}
