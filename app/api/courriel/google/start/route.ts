import { googleClient, encryptionReady } from "@/lib/mail/env";
import { callbackUrl, googleAuthUrl } from "@/lib/mail/oauth";
import { newOAuthState, redirectToSettings, redirectWithState, requireSessionRedirect } from "@/lib/mail/oauth-session";

export async function GET(request: Request) {
  const signedOut = await requireSessionRedirect(request);

  if (signedOut) return signedOut;
  if (!encryptionReady()) return redirectToSettings(request, "cle");
  const client = googleClient();

  if (!client) return redirectToSettings(request, "google");

  const state = newOAuthState();
  const location = googleAuthUrl({
    clientId: client.id,
    redirectUri: callbackUrl(request, "google"),
    state,
  });

  return redirectWithState(request, location, state);
}
