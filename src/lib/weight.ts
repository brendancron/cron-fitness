import type { UnitSystem, WeightEntry } from '../types'
import { signed } from './format'
import { CM_PER_IN } from './tdee'

export const LB_PER_KG = 2.20462
export const IN_PER_FT = 12

export function toDisplay(kg: number, units: UnitSystem): number {
  return units === 'imperial' ? kg * LB_PER_KG : kg
}

export function fromDisplay(value: number, units: UnitSystem): number {
  return units === 'imperial' ? value / LB_PER_KG : value
}

/**
 * A quantity measured per kilogram, restated per the reader's unit of weight.
 *
 * Protein guidance is written in g/kg because the literature is, but showing
 * "2.2 g per kg" to someone whose profile is in pounds asks them to convert a
 * figure they are meant to act on. In imperial it comes out near the familiar
 * gram-per-pound: 2.2 g/kg is 1 g/lb.
 */
export function perWeightUnit(perKg: number, units: UnitSystem): number {
  return units === 'imperial' ? perKg / LB_PER_KG : perKg
}

export function weightUnit(units: UnitSystem): string {
  return units === 'imperial' ? 'lb' : 'kg'
}

/** Formats a mass for display, to one decimal. */
export function formatWeight(kg: number, units: UnitSystem): string {
  return `${toDisplay(kg, units).toFixed(1)} ${weightUnit(units)}`
}

export interface FeetInches {
  feet: number
  inches: number
}

/**
 * Centimeters to whole feet and inches, rounded to the nearest inch. The carry
 * is the point: 182.9 cm is 71.9 in, which must read 6'0" and never 5'12".
 */
export function toFeetInches(cm: number): FeetInches {
  const totalInches = Math.max(0, Math.round(cm / CM_PER_IN))
  return { feet: Math.floor(totalInches / IN_PER_FT), inches: totalInches % IN_PER_FT }
}

/**
 * Feet and inches back to centimeters. Deliberately does not clamp the inches:
 * 5 ft 13 in is 6'1", and typing 69 into the inches box alone gives 5'9".
 */
export function fromFeetInches(feet: number, inches: number): number {
  return Math.max(0, feet * IN_PER_FT + inches) * CM_PER_IN
}

/** Formats a height the way it is spoken: 5'9" imperial, 180 cm metric. */
export function formatHeight(cm: number, units: UnitSystem): string {
  if (units !== 'imperial') return `${Math.round(cm)} cm`
  const { feet, inches } = toFeetInches(cm)
  return `${feet}'${inches}"`
}

/** Oldest first — the order every chart and average below assumes. */
/**
 * A change, not a mass: "-1.4 lb" reads as movement where "1.4 lb" would read
 * as a weight. Signed, converted, and carrying its unit.
 */
export function signedWeight(changeKg: number, units: UnitSystem): string {
  return `${signed(toDisplay(changeKg, units), 1)} ${weightUnit(units)}`
}

export function sortEntries(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

export const DAY_MS = 86_400_000

export interface TrendPoint {
  entry: WeightEntry
  time: number
  kg: number
  /** Trailing average over the window ending at this entry. */
  average: number
}

/**
 * Trailing average by *date*, not by entry count: a week's gap does not drag an
 * old reading into today's figure, and two weigh-ins on one day both count.
 * Day-to-day bodyweight is mostly water, so the average is the line to read.
 */
/**
 * Days in the trailing average. Day-to-day bodyweight is mostly water, so a
 * week's worth is what turns a jagged set of readings into a direction. Shared
 * so the Weight page and the profile describe the same line.
 */
export const TREND_WINDOW = 7

export function withTrend(entries: WeightEntry[], windowDays = TREND_WINDOW): TrendPoint[] {
  const sorted = sortEntries(entries)
  const times = sorted.map((e) => Date.parse(e.at))
  const span = windowDays * DAY_MS

  return sorted.map((entry, index) => {
    const end = times[index]
    let sum = 0
    let count = 0
    for (let i = index; i >= 0; i--) {
      if (end - times[i] > span) break
      sum += sorted[i].kg
      count++
    }
    return { entry, time: end, kg: entry.kg, average: count > 0 ? sum / count : entry.kg }
  })
}

/**
 * Change in the trailing average over the last `days`, which is what actually
 * tells you which way things are going. Null when there is nothing that old to
 * compare against.
 */
export function changeOver(points: TrendPoint[], days: number): number | null {
  if (points.length < 2) return null
  const latest = points[points.length - 1]
  const cutoff = latest.time - days * DAY_MS

  // The most recent point at or before the cutoff is the baseline.
  let baseline: TrendPoint | null = null
  for (const point of points) {
    if (point.time <= cutoff) baseline = point
    else break
  }
  if (!baseline) return null
  return latest.average - baseline.average
}

export function latestEntry(entries: WeightEntry[]): WeightEntry | null {
  const sorted = sortEntries(entries)
  return sorted[sorted.length - 1] ?? null
}

/** Value for a datetime-local input, in the browser's own timezone. */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

/** Reads a datetime-local value back as a full ISO instant. */
export function fromDateTimeLocal(value: string): string | null {
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString()
}

/** US formatting throughout, so dates read the same wherever this is opened. */
export const LOCALE = 'en-US'

/**
 * A bare `YYYY-MM-DD` is parsed as UTC midnight by `new Date`, so anywhere
 * west of UTC it renders as the day before — a date of birth typed as the
 * 18th comes back as the 17th. Pinning it to local midnight keeps a calendar
 * date the day it was written. Timestamps carry a zone already and are left
 * alone.
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function asLocalDate(iso: string): Date {
  return new Date(DATE_ONLY.test(iso) ? `${iso}T00:00:00` : iso)
}

export function formatDate(iso: string): string {
  return asLocalDate(iso).toLocaleDateString(LOCALE, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
