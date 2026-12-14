import type { EstimateLine, EstimateSummary } from "@/lib/estimate/calculate";

const LABOUR = new Set(["install", "tearoff"]);
const NOT_MATERIAL = new Set(["install", "tearoff", "travel", "permit", "disposal", "container"]);

export function materialLines(lines: EstimateLine[]): EstimateLine[] {
  return lines.filter((line) => !NOT_MATERIAL.has(line.code) && line.quantity > 0);
}

export function estimatedLabourHours(summary: Pick<EstimateSummary, "labourHours"> | null, lines: EstimateLine[]): number {
  if (summary && summary.labourHours > 0) return summary.labourHours;

  return lines.filter((line) => LABOUR.has(line.code)).reduce((sum, line) => sum + line.quantity, 0);
}

export function unitCostFor(lines: EstimateLine[], code: string): number {
  const line = [...lines].reverse().find((item) => item.code === code);
  return line ? Math.max(0, Math.round(line.unitPriceCents)) : 0;
}
