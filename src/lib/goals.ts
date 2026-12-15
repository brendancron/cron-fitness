import type { GoalDirection, WeightGoal } from '../types'
import type { TrendPoint } from './weight'
import { changeOver, DAY_MS } from './weight'
import { BMI_BANDS } from './bmi'

export type { GoalDirection, WeightGoal }

/**
 * The goals layer: what a metric is supposed to do, sitting between the
 * readings and the plan that acts on them.
 *
 * A weight goal is a triangle — destination, speed, deadline — of which the
 * person pins two and the third is derived. Only the speed emits anything a
 * strategy can use: a target weight implies no calorie number on its own,
 * while a rate does. The target is the stopping condition.
 */

/**
 * Energy in a kilogram of body mass — the 3,500 kcal per pound rule in metric.
 * A serviceable starting estimate that is known to over-predict as a deficit
 * runs on, which is why the plan should be corrected against the rate actually
 * observed rather than trusted to hold.
 */
export const KCAL_PER_KG = 7700

export const WEEK_MS = 7 * DAY_MS

export function signedRate(goal: Pick<WeightGoal, 'direction' | 'rateKgPerWeek'>): number | null {
  if (goal.rateKgPerWeek === null) return null
  if (goal.direction === 'maintain') return 0
  return goal.direction === 'lose' ? -Math.abs(goal.rateKgPerWeek) : Math.abs(goal.rateKgPerWeek)
}

/**
 * The constraint a rate hands to a strategy: kilocalories per day above or
 * below maintenance. This is the whole reason the rate is the corner that
 * matters — it is the only one that converts into something a diet can use.
 */
export function dailyEnergyDelta(rateKgPerWeek: number): number {
  return (rateKgPerWeek * KCAL_PER_KG) / 7
}

export type GoalStatus =
  | 'underdetermined'
  | 'open-ended'
  | 'resolved'
  | 'achieved'
  | 'unreachable'

export interface GoalResolution {
  status: GoalStatus
  direction: GoalDirection
  targetKg: number | null
  /** Signed kg per week, derived when a date was pinned instead. */
  rateKgPerWeek: number | null
  /** Signed kilograms still to go. */
  remainingKg: number | null
  weeks: number | null
  /** ISO timestamp of the projected arrival. */
  etaIso: string | null
}

const NOTHING: Omit<GoalResolution, 'status' | 'direction'> = {
  targetKg: null,
  rateKgPerWeek: null,
  remainingKg: null,
  weeks: null,
  etaIso: null,
}

/**
 * Fills in the corner of the triangle the person left open.
 *
 * `underdetermined` is a real answer, not a failure: a destination with
 * neither a speed nor a deadline cannot produce a plan, and the app should say
 * so rather than invent a rate.
 */
export function resolveGoal(
  goal: WeightGoal,
  currentKg: number | null,
  now: Date = new Date(),
): GoalResolution {
  const { direction, targetKg, byDate } = goal
  const base = { direction, ...NOTHING }

  if (direction === 'maintain') {
    return {
      ...base,
      status: targetKg === null ? 'underdetermined' : 'resolved',
      targetKg,
      rateKgPerWeek: 0,
      remainingKg: targetKg !== null && currentKg !== null ? targetKg - currentKg : null,
    }
  }

  const rate = signedRate(goal)

  // A speed with nowhere to be is a legitimate goal; it just never finishes.
  if (targetKg === null) {
    return rate === null
      ? { ...base, status: 'underdetermined' }
      : { ...base, status: 'open-ended', rateKgPerWeek: rate }
  }

  if (currentKg === null) {
    return { ...base, status: 'underdetermined', targetKg, rateKgPerWeek: rate }
  }

  const remainingKg = targetKg - currentKg
  const arrived = direction === 'lose' ? remainingKg >= 0 : remainingKg <= 0
  if (arrived) {
    return { ...base, status: 'achieved', targetKg, rateKgPerWeek: rate, remainingKg, weeks: 0 }
  }

  // A date pinned instead of a rate: the rate is whatever arriving demands.
  if (rate === null && byDate) {
    const weeks = (new Date(`${byDate}T00:00:00`).getTime() - now.getTime()) / WEEK_MS
    if (!Number.isFinite(weeks) || weeks <= 0) {
      return { ...base, status: 'unreachable', targetKg, remainingKg }
    }
    return {
      ...base,
      status: 'resolved',
      targetKg,
      rateKgPerWeek: remainingKg / weeks,
      remainingKg,
      weeks,
      etaIso: new Date(`${byDate}T00:00:00`).toISOString(),
    }
  }

  if (rate === null) return { ...base, status: 'underdetermined', targetKg, remainingKg }

  // Standing still never arrives. Pointing the wrong way cannot happen: the
  // rate takes its sign from the direction, and a target already behind you in
  // that direction was caught as achieved above.
  if (rate === 0) {
    return { ...base, status: 'unreachable', targetKg, rateKgPerWeek: rate, remainingKg }
  }

  const weeks = remainingKg / rate
  return {
    ...base,
    status: 'resolved',
    targetKg,
    rateKgPerWeek: rate,
    remainingKg,
    weeks,
    etaIso: new Date(now.getTime() + weeks * WEEK_MS).toISOString(),
  }
}

export type RateBand = 'gentle' | 'typical' | 'brisk' | 'aggressive'

export interface RateVerdict {
  band: RateBand
  /** Share of bodyweight per week, as a percentage. */
  percentPerWeek: number
  note: string
}

/**
 * Where a rate sits against the usual guidance, as a share of bodyweight
 * rather than an absolute — the same pounds per week asks more of a lighter
 * person, and asks more every week as weight comes off.
 *
 * Descriptive on purpose. The app names the band and leaves the choice alone.
 */
export function rateVerdict(
  rateKgPerWeek: number,
  bodyKg: number,
  direction: GoalDirection,
): RateVerdict | null {
  if (!(bodyKg > 0) || direction === 'maintain' || rateKgPerWeek === 0) return null
  const percentPerWeek = (Math.abs(rateKgPerWeek) / bodyKg) * 100

  if (direction === 'gain') {
    // Lean gain is far slower than loss; past roughly 0.5% a week the surplus
    // mostly arrives as fat.
    if (percentPerWeek <= 0.125) {
      return { band: 'gentle', percentPerWeek, note: 'Slow, and most of it tends to be lean.' }
    }
    if (percentPerWeek <= 0.3) {
      return { band: 'typical', percentPerWeek, note: 'The usual range for a lean gain.' }
    }
    if (percentPerWeek <= 0.5) {
      return { band: 'brisk', percentPerWeek, note: 'Fast for a gain; expect more fat with it.' }
    }
    return {
      band: 'aggressive',
      percentPerWeek,
      note: 'Beyond what muscle can be built at; the rest is fat.',
    }
  }

  if (percentPerWeek <= 0.5) {
    return { band: 'gentle', percentPerWeek, note: 'Easy to hold, and easy on lean mass.' }
  }
  if (percentPerWeek <= 1) {
    return { band: 'typical', percentPerWeek, note: 'The range usually suggested for fat loss.' }
  }
  if (percentPerWeek <= 1.5) {
    return { band: 'brisk', percentPerWeek, note: 'Demanding, and harder on lean mass.' }
  }
  return {
    band: 'aggressive',
    percentPerWeek,
    note: 'Well above the usual guidance. Worth discussing with a clinician.',
  }
}

/**
 * The rate the readings actually show, in the same units the goal is set in,
 * so intended and observed compare directly.
 */
export function observedRate(points: TrendPoint[], days = 28): number | null {
  const change = changeOver(points, days)
  if (change === null) return null
  return change / (days / 7)
}

/** The weight range a BMI band covers at a given height. */
export function weightRangeForBmi(heightCm: number, from: number, to: number): [number, number] {
  const m = heightCm / 100
  return [from * m * m, to * m * m]
}

/**
 * The healthy-BMI band expressed as weights — a suggestion to start from, not
 * a target to adopt. BMI cannot tell muscle from fat, so the number a person
 * settles on is theirs; this only says where the band sits.
 */
export function healthyWeightRange(heightCm: number): [number, number] | null {
  if (!(heightCm > 0)) return null
  const healthy = BMI_BANDS.find((b) => b.id === 'healthy')
  if (!healthy) return null
  return weightRangeForBmi(heightCm, healthy.from, healthy.to)
}
