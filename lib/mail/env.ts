export function encryptionSecret(): string {
  return process.env.EMAIL_ENCRYPTION_KEY?.trim() ?? "";
}

export function encryptionReady(): boolean {
  return encryptionSecret().length > 0;
}

export function googleReady(): boolean {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim());
}

export function microsoftReady(): boolean {
  return Boolean(process.env.MS_OAUTH_CLIENT_ID?.trim() && process.env.MS_OAUTH_CLIENT_SECRET?.trim());
}

export function microsoftTenant(): string {
  return process.env.MS_OAUTH_TENANT?.trim() || "common";
}

export function googleClient(): { id: string; secret: string } | null {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? "";
  const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? "";

  return id && secret ? { id, secret } : null;
}

export function microsoftClient(): { id: string; secret: string } | null {
  const id = process.env.MS_OAUTH_CLIENT_ID?.trim() ?? "";
  const secret = process.env.MS_OAUTH_CLIENT_SECRET?.trim() ?? "";

  return id && secret ? { id, secret } : null;
}
