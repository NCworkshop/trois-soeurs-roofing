const ZONE = "America/Toronto";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((item) => item.type === type)?.value ?? "";
}

export function formatTorontoInput(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return `${part(parts, "year")}-${part(parts, "month")}-${part(parts, "day")}T${part(parts, "hour")}:${part(parts, "minute")}`;
}

function offsetMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const wall = Date.UTC(
    Number(part(parts, "year")),
    Number(part(parts, "month")) - 1,
    Number(part(parts, "day")),
    Number(part(parts, "hour")),
    Number(part(parts, "minute")),
    Number(part(parts, "second")),
  );

  return Math.round((wall - instant.getTime()) / 60_000);
}

export function parseTorontoLocal(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());

  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;

  const wall = Date.UTC(year, month - 1, day, hour, minute, 0);
  const first = new Date(wall - offsetMinutes(new Date(wall)) * 60_000);
  const resolved = new Date(wall - offsetMinutes(first) * 60_000);

  if (formatTorontoInput(resolved) !== value.trim()) return null;

  return resolved;
}

export function addCalendarDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);

  if (!match) return isoDate;

  const shifted = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");

  return `${shifted.getUTCFullYear()}-${month}-${day}`;
}

export function torontoWeek(now: Date): { start: Date; end: Date; label: string } {
  const date = formatTorontoInput(now).slice(0, 10);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short" }).format(now);
  const index = WEEKDAYS.indexOf(weekday as (typeof WEEKDAYS)[number]);
  const fromMonday = index <= 0 ? 6 : index - 1;
  const label = addCalendarDays(date, -fromMonday);
  const start = parseTorontoLocal(`${label}T00:00`);
  const end = parseTorontoLocal(`${addCalendarDays(label, 7)}T00:00`);

  if (!start || !end) {
    throw new Error("Semaine invalide.");
  }

  return { start, end, label };
}

export function hoursInWindow(start: Date, end: Date | null, windowStart: Date, windowEnd: Date, now: Date): number {
  const stop = end ?? now;
  const from = Math.max(start.getTime(), windowStart.getTime());
  const to = Math.min(stop.getTime(), windowEnd.getTime());

  if (to <= from) return 0;

  return (to - from) / 3_600_000;
}

export function dollarsToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, "").replace(",", ".");

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const cents = Math.round(Number(cleaned) * 100);

  if (!Number.isFinite(cents) || cents > 100_000_000) return null;

  return cents;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
