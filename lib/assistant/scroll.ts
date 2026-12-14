export type TranscriptRole = "user" | "assistant";

export function nearBottom(scrollTop: number, scrollHeight: number, clientHeight: number, threshold = 48): boolean {
  return scrollHeight - scrollTop - clientHeight <= threshold;
}

export function shouldAutoScroll(input: {
  nearBottom: boolean;
  latestRole: TranscriptRole | null;
}): boolean {
  if (input.latestRole === "user") return true;
  return input.nearBottom;
}
