import type { MessageKey } from "@/lib/i18n";

export const lineCopy = {
  shingles: { label: "lines.shingles", unit: "units.bundle" },
  underlayment: { label: "lines.underlayment", unit: "units.roll" },
  iceWater: { label: "lines.iceWater", unit: "units.roll" },
  starter: { label: "lines.starter", unit: "units.bundle" },
  ridgeCap: { label: "lines.ridgeCap", unit: "units.bundle" },
  nails: { label: "lines.nails", unit: "units.box" },
  elastomerBase: { label: "lines.elastomerBase", unit: "units.roll" },
  elastomerCap: { label: "lines.elastomerCap", unit: "units.roll" },
  primer: { label: "lines.primer", unit: "units.pail" },
  fasteners: { label: "lines.fasteners", unit: "units.box" },
  tpo: { label: "lines.tpo", unit: "units.roll" },
  coverBoard: { label: "lines.coverBoard", unit: "units.sheet" },
  metalPanels: { label: "lines.metalPanels", unit: "units.square" },
  screws: { label: "lines.screws", unit: "units.box" },
  closures: { label: "lines.closures", unit: "units.box" },
  dripEdge: { label: "lines.dripEdge", unit: "units.piece" },
  ridgeVent: { label: "lines.ridgeVent", unit: "units.foot" },
  vents: { label: "lines.vents", unit: "units.each" },
  chimneys: { label: "lines.chimneys", unit: "units.each" },
  skylights: { label: "lines.skylights", unit: "units.each" },
  install: { label: "lines.install", unit: "units.hour" },
  tearoff: { label: "lines.tearoff", unit: "units.hour" },
  container: { label: "lines.container", unit: "units.each" },
  disposal: { label: "lines.disposal", unit: "units.squareLayer" },
  travel: { label: "lines.travel", unit: "units.trip" },
  permit: { label: "lines.permit", unit: "units.each" },
} as const satisfies Record<string, { label: MessageKey; unit: MessageKey }>;

export type LineCode = keyof typeof lineCopy;

export function lineCopyFor(code: string): { label: MessageKey; unit: MessageKey } {
  if (!(code in lineCopy)) {
    throw new Error(`Ligne de soumission inconnue : ${code}`);
  }

  return lineCopy[code as LineCode];
}
