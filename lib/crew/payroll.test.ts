import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { payrollCsv } from "./payroll";

describe("payroll csv", () => {
  it("uses a semicolon and a comma decimal for a French spreadsheet", () => {
    const csv = payrollCsv([
      { name: "Léa; Tremblay", username: "lea", week: "2026-12-14", hours: 7.5, hourlyCents: 4_050 },
    ]);

    assert.ok(csv.startsWith("\uFEFF"));
    assert.match(csv, /"Léa; Tremblay";lea;2026-12-14;7,50;40,50;303,75/);
  });
});
