import type { GoalDirection, Goals, MaintainGoal, Pace, PushGoal, WeightGoal } from '../types'
import { atLeast, atMost, NO_GOAL } from '../types'
import type { TrendPoint } from './weight'
import { changeOver, DAY_MS } from './weight'
import { BMI_BANDS } from './bmi'

export type { GoalDirection, MaintainGoal, Pace, PushGoal, WeightGoal }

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

/**
 * Each pace as a share of bodyweight per week.
 *
 * A gain is held to a far slower standard than a loss: fat can be shed much
 * faster than muscle can be built, so a surplus run at loss speeds arrives
 * mostly as fat. `medium` is the suggested one in both directions.
 */
export const PACE_PERCENT: Record<Exclude<GoalDirection, 'maintain'>, Record<Pace, number>> = {
  lose: { mild: 0.25, medium: 0.5, aggressive: 1 },
  gain: { mild: 0.125, medium: 0.25, aggressive: 0.5 },
}

export const PACES: Pace[] = ['mild', 'medium', 'aggressive']
export const SUGGESTED_PACE: Pace = 'medium'

export type Pushing = Exclude<GoalDirection, 'maintain'>

/**
 * The paces are named per direction, because what gets worse as you push is
 * not the same thing going each way.
 *
 * Losing faster is harder: more hunger to sit with, and more lean mass going
 * with the fat. Gaining faster is easier — eating more usually is — and what
 * degrades instead is what the gain is made of. Calling a fast gain
 * "aggressive" borrows the language of effort for a cost that is really about
 * composition.
 */
export const PACE_LABELS: Record<Pushing, Record<Pace, string>> = {
  lose: { mild: 'Mild', medium: 'Medium', aggressive: 'Aggressive' },
  gain: { mild: 'Lean', medium: 'Steady', aggressive: 'Fast' },
}

export const PACE_NOTES: Record<Pushing, Record<Pace, string>> = {
  lose: {
    mild: 'Slow, and the easiest to keep to.',
    medium: 'The usual suggestion, and the one most plans assume.',
    aggressive: 'Demanding to hold, and harder on lean mass.',
  },
  gain: {
    mild: 'Slowest, and the least of it arrives as fat.',
    medium: 'The usual suggestion for putting on size.',
    aggressive: 'Quick, but a larger share of it will be fat.',
  },
}

const BEYOND_NOTES: Record<Pushing, string> = {
  lose: 'Faster than any of the usual paces. Worth discussing with a clinician.',
  gain: 'Faster than muscle can be built, so most of the excess will be fat.',
}

/** What a pace works out to, in kilos a week, for a body of this weight. */
export function paceRate(
  pace: Pace,
  direction: GoalDirection,
  bodyKg: number,
): number | null {
  if (direction === 'maintain' || !(bodyKg > 0)) return null
  const percent = PACE_PERCENT[direction][pace]
  const magnitude = (percent / 100) * bodyKg
  return direction === 'lose' ? -magnitude : magnitude
}

export function signedRate(
  goal: Pick<PushGoal, 'direction' | 'pace'>,
  bodyKg: number | null,
): number | null {
  if (bodyKg === null) return null
  return paceRate(goal.pace, goal.direction, bodyKg)
}

/** The band a maintain goal holds, low to high. */
export function maintainBand(goal: MaintainGoal): [number, number] | null {
  if (goal.holdKg === null) return null
  return [goal.holdKg - goal.toleranceKg, goal.holdKg + goal.toleranceKg]
}

/**
 * The constraint a rate hands to a strategy: kilocalories per day above or
 * below maintenance. This is the whole reason the rate is the corner that
 * matters — it is the only one that converts into something a diet can use.
 */
export function dailyEnergyDelta(rateKgPerWeek: number): number {
  return (rateKgPerWeek * KCAL_PER_KG) / 7
}

/**
 * Grams of protein per kilogram of anchor weight, by what the goal is doing.
 *
 * Protein is the lever that offsets what a deficit costs in lean mass, so the
 * floor rises with the pace: the pace already encodes how much is at risk, and
 * the fastest loss is the one the card warns is "harder on lean mass". Tying
 * the two together is the point — a goal that pushes harder should ask for
 * more protection, not the same amount.
 *
 * Gaining sits at the base figure whatever the pace. A surplus defends lean
 * mass on its own; what a fast gain costs is the fat fraction, which is not
 * something protein fixes.
 */
export const BASE_PROTEIN_G_PER_KG = 1.6

export const PROTEIN_G_PER_KG: Record<Pushing, Record<Pace, number>> = {
  lose: { mild: 1.8, medium: 2.0, aggressive: 2.2 },
  gain: { mild: BASE_PROTEIN_G_PER_KG, medium: BASE_PROTEIN_G_PER_KG, aggressive: BASE_PROTEIN_G_PER_KG },
}

export interface ProteinFloor {
  /** Grams a day, to the nearest five. */
  grams: number
  gPerKg: number
  anchorKg: number
  /** Which weight the floor was taken from. */
  anchor: 'target' | 'current'
}

/**
 * What the goal asks of protein, in grams a day.
 *
 * Anchored to the weight you are heading for rather than the one you are on.
 * Scaled to current weight the floor would fall as you lose, which is backwards
 * — the leaner you get the more protein defends what is left. Against the
 * target it is a constant: slightly generous at the start, correct on arrival.
 *
 * An open-ended goal has no target to anchor to, so it falls back to the body
 * on the scale today and says so.
 *
 * Unlike the calorie figure this needs no maintenance estimate, so it survives
 * a profile that has not filled in its age or height.
 */
export function proteinFloor(goal: WeightGoal, currentKg: number | null = null): ProteinFloor | null {
  const targetKg = goal.direction === 'maintain' ? goal.holdKg : goal.targetKg
  const anchorKg = targetKg ?? currentKg
  if (anchorKg === null || anchorKg <= 0) return null

  const gPerKg =
    goal.direction === 'maintain' ? BASE_PROTEIN_G_PER_KG : PROTEIN_G_PER_KG[goal.direction][goal.pace]

  return {
    grams: Math.round((anchorKg * gPerKg) / 5) * 5,
    gPerKg,
    anchorKg,
    anchor: targetKg === null ? 'current' : 'target',
  }
}

/**
 * The inverse of `dailyEnergyDelta`: what an intake does to the scale.
 *
 * The goal derives a calorie figure from a pace, so running it backwards turns
 * a hand-set calorie figure into the pace it actually implies. That is what
 * lets a tinkered-with ceiling answer for itself — set 3,000 against a 2,833
 * maintenance and it can say you would gain, rather than leaving you to work
 * out what the number you just typed means.
 *
 * It inherits the same optimism as the forward conversion: 7,700 cal a kilo
 * over-predicts as a deficit runs on.
 */
export function rateFromCalories(caloriesPerDay: number, maintenanceCalories: number): number {
  return ((caloriesPerDay - maintenanceCalories) * 7) / KCAL_PER_KG
}

export type GoalStatus =
  | 'underdetermined'
  | 'open-ended'
  | 'resolved'
  | 'achieved'
  /** Maintaining, and inside the band. */
  | 'holding'
  /** Maintaining, and outside it. */
  | 'drifted'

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
  /** The band a maintain goal holds, low to high. Null for the others. */
  bandKg: [number, number] | null
}

const NOTHING: Omit<GoalResolution, 'status' | 'direction'> = {
  targetKg: null,
  rateKgPerWeek: null,
  remainingKg: null,
  weeks: null,
  etaIso: null,
  bandKg: null,
}

/**
 * What a goal works out to against the weight on the scale today.
 *
 * `underdetermined` is a real answer rather than a failure: a pace is a share
 * of bodyweight, so without a reading there is no rate to state and nothing to
 * hand a plan. Saying so beats inventing a number.
 */
export function resolveGoal(
  goal: WeightGoal,
  currentKg: number | null,
  now: Date = new Date(),
): GoalResolution {
  const { direction } = goal
  const base = { direction, ...NOTHING }

  if (goal.direction === 'maintain') {
    const bandKg = maintainBand(goal)
    if (bandKg === null || currentKg === null) {
      return { ...base, status: 'underdetermined', targetKg: goal.holdKg, bandKg }
    }
    // Inside or outside is the only question a band can answer, and unlike a
    // target it can be answered today rather than on arrival.
    const inside = currentKg >= bandKg[0] && currentKg <= bandKg[1]
    return {
      ...base,
      status: inside ? 'holding' : 'drifted',
      targetKg: goal.holdKg,
      rateKgPerWeek: 0,
      remainingKg: goal.holdKg === null ? null : goal.holdKg - currentKg,
      bandKg,
    }
  }

  const { targetKg } = goal
  const rate = signedRate(goal, currentKg)

  // A speed with nowhere to be is a legitimate goal; it just never finishes.
  if (targetKg === null) {
    return rate === null
      ? { ...base, status: 'underdetermined' }
      : { ...base, status: 'open-ended', rateKgPerWeek: rate }
  }

  if (currentKg === null || rate === null) {
    return { ...base, status: 'underdetermined', targetKg, rateKgPerWeek: rate }
  }

  const remainingKg = targetKg - currentKg
  const arrived = direction === 'lose' ? remainingKg >= 0 : remainingKg <= 0
  if (arrived) {
    return { ...base, status: 'achieved', targetKg, rateKgPerWeek: rate, remainingKg, weeks: 0 }
  }

  // Nothing here can fail to arrive: every pace is a positive share of
  // bodyweight, the sign comes from the direction, and a target already behind
  // you was caught as achieved above. `unreachable` belongs to the date path.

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

/**
 * Which pace a rate corresponds to for a given body, or `beyond` when it is
 * faster than any of them.
 *
 * One vocabulary on purpose: the presets a person picks from and the judgement
 * passed on a rate are the same three words, so there is nothing to reconcile
 * between what was chosen and what it is called afterwards.
 */
/**
 * The macro bounds a weight goal generates.
 *
 * Setting a goal writes these outright — it does not negotiate with whatever
 * was there before. The goal is upstream of the macros, so what it implies
 * replaces the old figures rather than sitting beside them waiting to be
 * reconciled. Two numbers for one decision is how the page ended up with a
 * hand-typed ceiling quietly disagreeing with the goal above it.
 *
 * Carbs and fat are left free. The goal has an opinion about the size of the
 * day and about protein; how the rest of the energy divides is still yours to
 * set afterwards.
 *
 * Either bound can come out empty without the other being affected: calories
 * need a maintenance estimate, which needs an age and a height, while protein
 * needs only a weight to take a share of.
 */
export function macrosFromGoal(
  goal: WeightGoal,
  currentKg: number | null,
  maintenanceCalories: number | null,
): Goals {
  const rate = resolveGoal(goal, currentKg).rateKgPerWeek
  const floor = proteinFloor(goal, currentKg)

  return {
    calories:
      maintenanceCalories !== null && rate !== null
        ? atMost(Math.round(maintenanceCalories + dailyEnergyDelta(rate)))
        : NO_GOAL,
    protein: floor === null ? NO_GOAL : atLeast(floor.grams),
    carbs: NO_GOAL,
    fat: NO_GOAL,
  }
}

export type PaceBand = Pace | 'beyond'

export interface PaceVerdict {
  band: PaceBand
  /** Share of bodyweight per week, as a percentage. */
  percentPerWeek: number
  note: string
}

export function paceVerdict(
  rateKgPerWeek: number,
  bodyKg: number,
  direction: GoalDirection,
): PaceVerdict | null {
  if (!(bodyKg > 0) || direction === 'maintain' || rateKgPerWeek === 0) return null
  const percentPerWeek = (Math.abs(rateKgPerWeek) / bodyKg) * 100
  const thresholds = PACE_PERCENT[direction]

  const band = PACES.find((pace) => percentPerWeek <= thresholds[pace] + 1e-9)
  if (!band) return { band: 'beyond', percentPerWeek, note: BEYOND_NOTES[direction] }
  return { band, percentPerWeek, note: PACE_NOTES[direction][band] }
}

/**
 * Where a healthy BMI puts you, as a goal to start from.
 *
 * Above the band it suggests coming down to its top edge, and below it suggests
 * coming up to the bottom — the near edge, not the middle, because the first
 * target worth setting is the one that reaches the range. Inside the band it
 * suggests holding where you are. A suggestion in every case: BMI cannot tell
 * muscle from fat, so the number a person settles on is theirs.
 */
export interface PaceOption {
  pace: Pace
  /** Signed kilograms a week at this pace, for this body. */
  rateKgPerWeek: number
  /** The share of bodyweight that rate is, which is what the pace really is. */
  percentPerWeek: number
  weeks: number | null
  etaIso: string | null
}

/**
 * Every pace side by side, each with the date it would finish on.
 *
 * This is how a deadline is chosen now: instead of naming a date and being
 * handed whatever rate it demands — which can quietly be a rate nobody should
 * attempt — you see the three honest paces and pick the date that comes with
 * one.
 */
export function paceOptions(
  direction: GoalDirection,
  targetKg: number | null,
  currentKg: number | null,
  now: Date = new Date(),
): PaceOption[] {
  if (direction === 'maintain' || currentKg === null) return []
  return PACES.map((pace) => {
    const rateKgPerWeek = paceRate(pace, direction, currentKg) as number
    const percentPerWeek = PACE_PERCENT[direction][pace]
    if (targetKg === null) {
      return { pace, rateKgPerWeek, percentPerWeek, weeks: null, etaIso: null }
    }
    const remaining = targetKg - currentKg
    const arrived = direction === 'lose' ? remaining >= 0 : remaining <= 0
    if (arrived || Math.sign(remaining) !== Math.sign(rateKgPerWeek)) {
      return { pace, rateKgPerWeek, percentPerWeek, weeks: null, etaIso: null }
    }
    const weeks = remaining / rateKgPerWeek
    return {
      pace,
      rateKgPerWeek,
      percentPerWeek,
      weeks,
      etaIso: new Date(now.getTime() + weeks * WEEK_MS).toISOString(),
    }
  })
}

/**
 * How far inside the healthy band a recommendation aims, in BMI points.
 *
 * The bands are half-open — healthy is [18.5, 25) — so the weight at exactly
 * BMI 25 reads back as overweight. A recommendation that landed on the edge
 * would be pointing at a weight the app itself declines to call healthy, and
 * it said so out loud once the target's band was displayed. A tenth inside is
 * the smallest step that makes the target mean what it claims.
 */
const INSIDE_BAND = 0.1

export function recommendedGoal(
  heightCm: number | null,
  currentKg: number | null,
): { direction: GoalDirection; targetKg: number } | null {
  if (heightCm === null || currentKg === null) return null
  const range = healthyWeightRange(heightCm)
  const healthy = BMI_BANDS.find((b) => b.id === 'healthy')
  if (!range || !healthy) return null
  // The edges decide the direction; the targets sit just inside them.
  const [lo, hi] = range
  if (currentKg > hi) {
    return { direction: 'lose', targetKg: weightForBmi(heightCm, healthy.to - INSIDE_BAND) }
  }
  if (currentKg < lo) {
    return { direction: 'gain', targetKg: weightForBmi(heightCm, healthy.from + INSIDE_BAND) }
  }
  return { direction: 'maintain', targetKg: currentKg }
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
/** The weight that gives this BMI at this height. */
export function weightForBmi(heightCm: number, bmi: number): number {
  const m = heightCm / 100
  return bmi * m * m
}

export function healthyWeightRange(heightCm: number): [number, number] | null {
  if (!(heightCm > 0)) return null
  const healthy = BMI_BANDS.find((b) => b.id === 'healthy')
  if (!healthy) return null
  return weightRangeForBmi(heightCm, healthy.from, healthy.to)
}
