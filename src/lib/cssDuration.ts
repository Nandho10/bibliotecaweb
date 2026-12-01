export function parseCssDurationMs(varName: string, fallbackMs: number): number {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
  if (!raw) return fallbackMs;
  const match = raw.match(/^([+-]?(?:\d+\.?\d*|\.\d+))\s*(ms|s)?$/i);
  if (!match) return fallbackMs;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num) || num < 0) return fallbackMs;
  const unit = (match[2] || "ms").toLowerCase();
  return unit === "s" ? Math.round(num * 1000) : Math.round(num);
}
