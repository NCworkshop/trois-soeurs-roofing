import { encryptionReady, microsoftClient } from "@/lib/mail/env";
import { MailFailure } from "@/lib/mail/errors";
import { callbackUrl, exchangeMicrosoftCode } from "@/lib/mail/oauth";
import { readOAuthState, redirectToSettings, requireSessionRedirect, statesMatch } from "@/lib/mail/oauth-session";
import { rememberOAuthIdentity } from "@/lib/mail/sync";
import { saveOAuthAccount } from "@/lib/mail/store";

export async function GET(request: Request) {
  const signedOut = await requireSessionRedirect(request);

  if (signedOut) return signedOut;

  const url = new URL(request.url);

  if (url.searchParams.get("error")) return redirectToSettings(request, "annule");
  if (!encryptionReady()) return redirectToSettings(request, "cle");

  const client = microsoftClient();
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";

  if (!client || !code || !statesMatch(await readOAuthState(), state)) {
    return redirectToSettings(request, "erreur");
  }

  try {
    const tokens = await exchangeMicrosoftCode({
      code,
      redirectUri: callbackUrl(request, "microsoft"),
      clientId: client.id,
      clientSecret: client.secret,
    });

    if (!tokens.refreshToken) throw new MailFailure("auth");

    const email = await rememberOAuthIdentity("microsoft", tokens.accessToken);

    await saveOAuthAccount({
      provider: "microsoft",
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
