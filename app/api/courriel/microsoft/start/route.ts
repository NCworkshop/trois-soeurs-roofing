import { encryptionReady, microsoftClient } from "@/lib/mail/env";
import { callbackUrl, microsoftAuthUrl } from "@/lib/mail/oauth";
import { newOAuthState, redirectToSettings, redirectWithState, requireSessionRedirect } from "@/lib/mail/oauth-session";

export async function GET(request: Request) {
  const signedOut = await requireSessionRedirect(request);

  if (signedOut) return signedOut;
  if (!encryptionReady()) return redirectToSettings(request, "cle");

  const client = microsoftClient();

  if (!client) return redirectToSettings(request, "microsoft");

  const state = newOAuthState();
  const location = microsoftAuthUrl({
    clientId: client.id,
    redirectUri: callbackUrl(request, "microsoft"),
    state,
  });

  return redirectWithState(request, location, state);
}
