import { encryptionReady, googleClient } from "@/lib/mail/env";
import { MailFailure } from "@/lib/mail/errors";
import { callbackUrl, exchangeGoogleCode } from "@/lib/mail/oauth";
import { readOAuthState, redirectToSettings, requireSessionRedirect, statesMatch } from "@/lib/mail/oauth-session";
import { rememberOAuthIdentity } from "@/lib/mail/sync";
import { saveOAuthAccount } from "@/lib/mail/store";

export async function GET(request: Request) {
  const signedOut = await requireSessionRedirect(request);

  if (signedOut) return signedOut;

  const url = new URL(request.url);

  if (url.searchParams.get("error")) return redirectToSettings(request, "annule");
  if (!encryptionReady()) return redirectToSettings(request, "cle");

  const client = googleClient();
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";

  if (!client || !code || !statesMatch(await readOAuthState(), state)) {
    return redirectToSettings(request, "erreur");
  }

  try {
    const tokens = await exchangeGoogleCode({
      code,
      redirectUri: callbackUrl(request, "google"),
      clientId: client.id,
      clientSecret: client.secret,
    });

    if (!tokens.refreshToken) throw new MailFailure("auth");

    const email = await rememberOAuthIdentity("gmail", tokens.accessToken);

    await saveOAuthAccount({
      provider: "gmail",
      email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
    });

    return redirectToSettings(request, "ok");
  } catch {
    return redirectToSettings(request, "erreur");
  }
}
