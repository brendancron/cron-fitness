/** Round to at most `places` decimals and drop trailing zeros. */
export function trim(value: number, places = 1): string {
  if (!Number.isFinite(value)) return '0'
  const rounded = Number(value.toFixed(places))
  return String(rounded)
}

export function grams(value: number): string {
  return `${Math.round(value)} g`
}

export function cal(value: number): string {
  return `${Math.round(value).toLocaleString()} cal`
}

/** Signed difference, for "248 g left" / "12 g over" style readouts. */
export function signed(value: number, places = 0): string {
  const rounded = Number(value.toFixed(places))
  return rounded > 0 ? `+${rounded}` : String(rounded)
}

export function percent(value: number): string {
  return `${Math.round(value)}%`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Joins a list for prose: "a", "a and b", "a, b and c". */
export function listSentence(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

export function id(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`
}
