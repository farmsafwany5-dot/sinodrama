/**
 * Shared formatting helpers to keep Western numerals (0-9) and proper
 * Arabic grammar consistent across the entire SinoDrama application.
 */

export function formatNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0
  return num.toLocaleString('en-US')
}

export function formatDate(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Grammatically accurate Arabic pluralization for count of works (أعمال):
 * - 0: لا توجد أعمال
 * - 1: عمل واحد
 * - 2: عملان
 * - 3–10: {n} أعمال
 * - 11+: {n} عمل
 */
export function formatArabicWorksCount(
  count: number,
  grammaticalCase: 'nominative' | 'genitive' = 'nominative',
): string {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0))
  if (n === 0) return 'لا توجد أعمال'
  if (n === 1) return 'عمل واحد'
  if (n === 2) return grammaticalCase === 'genitive' ? 'عملين' : 'عملان'
  if (n <= 10) return `${formatNumber(n)} أعمال`
  return `${formatNumber(n)} عمل`
}
