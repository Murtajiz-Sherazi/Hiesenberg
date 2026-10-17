/** Decode the authoritative API shape; fractional progress is never a percent. */
export function extractProgress(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const data = value as Record<string, unknown>;
  if (data.goal) return extractProgress(data.goal);
  if (typeof data.progressPercent === "number" && Number.isFinite(data.progressPercent)) {
    return Math.min(100, Math.max(0, data.progressPercent));
  }
  if (typeof data.progress === "number" && Number.isFinite(data.progress)) {
    return Math.min(100, Math.max(0, data.progress * 100));
  }
  return 0;
}
