import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hoursInWindow, parseTorontoLocal, torontoWeek } from "./time";

describe("Toronto time", () => {
  it("reads a winter local time as UTC-5", () => {
    const parsed = parseTorontoLocal("2026-12-14T08:30");

    assert.equal(parsed?.toISOString(), "2026-12-14T13:30:00.000Z");
  });

  it("rejects the spring-forward gap", () => {
    assert.equal(parseTorontoLocal("2026-03-08T02:30"), null);
  });

  it("starts the week on Monday", () => {
    const week = torontoWeek(new Date("2026-12-16T18:00:00.000Z"));

    assert.equal(week.label, "2026-12-14");
    assert.equal(week.start.toISOString(), "2026-12-14T05:00:00.000Z");
    assert.equal(week.end.toISOString(), "2026-12-21T05:00:00.000Z");
  });

  it("counts only the hours inside the week", () => {
    const week = torontoWeek(new Date("2026-12-16T18:00:00.000Z"));
    const sunday = parseTorontoLocal("2026-12-13T22:00");
    const monday = parseTorontoLocal("2026-12-14T02:00");

    assert.ok(sunday && monday);
    assert.equal(hoursInWindow(sunday, monday, week.start, week.end, week.end), 2);
    assert.equal(
      hoursInWindow(parseTorontoLocal("2026-12-14T08:00")!, null, week.start, week.end, parseTorontoLocal("2026-12-14T10:00")!),
      2,
    );
  });
});
