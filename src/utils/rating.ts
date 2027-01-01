/**
 * Converts legacy 0–100 ratings to the new 1–10 scale seamlessly while leaving
 * values already on the 0–10 scale untouched.
 */
export function toTenScale(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  const normalized = value > 10 ? value / 10 : value
  return Math.min(10, Math.max(0, Math.round(normalized * 10) / 10))
}

export function formatRatingTen(value: number): string {
  return toTenScale(value).toFixed(1)
}

export function ratingToPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(toTenScale(value) * 10)))
}
