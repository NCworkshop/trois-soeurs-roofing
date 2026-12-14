import type { MessageKey, Translator } from "./i18n";

const statusKeys = {
  DRAFT: "status.DRAFT",
  SUBMITTED: "status.SUBMITTED",
  SENT: "status.SENT",
  WON: "status.WON",
  LOST: "status.LOST",
} as const satisfies Record<string, MessageKey>;

export function statusLabel(status: keyof typeof statusKeys, t: Translator): string {
  return t(statusKeys[status]);
}

const priorityKeys = {
  LOW: "priority.LOW",
  NORMAL: "priority.NORMAL",
  HIGH: "priority.HIGH",
  URGENT: "priority.URGENT",
} as const satisfies Record<string, MessageKey>;

export function priorityLabel(priority: keyof typeof priorityKeys, t: Translator): string {
  return t(priorityKeys[priority]);
}

const jobTypeKeys = {
  ROOF_REPAIR: "jobType.ROOF_REPAIR",
  REPLACEMENT: "jobType.REPLACEMENT",
  INSPECTION: "jobType.INSPECTION",
} as const satisfies Record<string, MessageKey>;

export function jobTypeLabel(type: keyof typeof jobTypeKeys, t: Translator): string {
  return t(jobTypeKeys[type]);
}

export const priorityRank: Record<keyof typeof priorityKeys, number> = {
  URGENT: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
};
