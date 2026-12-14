import { validEmail } from "@/lib/postal";

export type AddressBookClient = { id: string; email: string };
export type AddressBookJob = { id: string; clientId: string; updatedAt: number };

/** Pull an email out of `Name <user@example.com>` and lowercase it. */
export function normalizeAddress(value: string): string {
  const trimmed = value.trim().toLowerCase();
  const angled = trimmed.match(/<([^<>]+)>/);
  const candidate = (angled?.[1] ?? trimmed).trim();

  return validEmail(candidate) ? candidate : "";
}

export function splitAddresses(value: string): string[] {
  const seen = new Set<string>();

  for (const part of value.split(/[,;]/)) {
    const address = normalizeAddress(part);

    if (address) seen.add(address);
  }

  return [...seen];
}

/**
 * A message belongs to a client when their address is the sender or a recipient.
 * Comparison is case-insensitive. The first client in the list wins if two share an address.
 */
export function matchClientId(
  message: { from: string; to: string[] },
  clients: readonly AddressBookClient[],
): string | null {
  const involved = new Set<string>();
  const from = normalizeAddress(message.from);

  if (from) involved.add(from);

  for (const recipient of message.to) {
    const address = normalizeAddress(recipient);

    if (address) involved.add(address);
  }

  for (const client of clients) {
    const address = normalizeAddress(client.email);

    if (address && involved.has(address)) return client.id;
  }

  return null;
}

/** Among a client's chantiers, keep the one updated most recently. */
export function matchJobId(clientId: string | null, jobs: readonly AddressBookJob[]): string | null {
  if (!clientId) return null;

  let best: AddressBookJob | null = null;

  for (const job of jobs) {
    if (job.clientId !== clientId) continue;
    if (!best || job.updatedAt > best.updatedAt) best = job;
  }

  return best?.id ?? null;
}
