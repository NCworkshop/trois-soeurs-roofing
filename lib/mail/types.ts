export type MailProvider = "gmail" | "microsoft" | "imap";

export type MailAccountView = {
  linked: boolean;
  provider: "" | MailProvider;
  email: string;
  status: "" | "connected" | "error";
  lastError: "" | "auth" | "network" | "config" | "key";
  lastSyncAt: Date | null;
};
