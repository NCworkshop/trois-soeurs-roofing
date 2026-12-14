export type MailErrorCode = "auth" | "network" | "config" | "key";

/** A mailbox failure. The message is the code only, never a token or a password. */
export class MailFailure extends Error {
  readonly code: MailErrorCode;

  constructor(code: MailErrorCode) {
    super(code);
    this.code = code;
  }
}

export function asMailFailure(error: unknown): MailFailure {
  if (error instanceof MailFailure) return error;
  return new MailFailure("network");
}
