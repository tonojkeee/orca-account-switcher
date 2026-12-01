// Shared runtime boundary parsing helpers.

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function asTimestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value.trim())
    return Number.isFinite(ms) ? ms : null
  }
  return null
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/** Format a future reset timestamp as `2д 12ч 23м`, `4ч 22м`, or `15м`. */
export function formatResetDuration(resetsAt: number | null | undefined, nowMs: number = Date.now()): string | null {
  if (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt <= nowMs) return null
  const totalMins = Math.floor((resetsAt - nowMs) / 60_000)
  const days = Math.floor(totalMins / 1440)
  const hours = Math.floor((totalMins % 1440) / 60)
  const mins = totalMins % 60
  if (days > 0) return `${days}д ${hours}ч ${mins}м`
  if (hours > 0) return `${hours}ч ${mins}м`
  return `${Math.max(1, mins)}м`
}
