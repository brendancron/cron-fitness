/** Mifflin-St Jeor resting metabolic rate, scaled by activity. */

import type { ActivityLevel, Sex } from '../types'

export type { ActivityLevel, Sex }

export const ACTIVITY: Record<ActivityLevel, { label: string; hint: string; factor: number }> = {
  sedentary: { label: 'Sedentary', hint: 'Desk work, little exercise', factor: 1.2 },
  light: { label: 'Lightly active', hint: 'Training 1-3 days a week', factor: 1.375 },
  moderate: { label: 'Moderately active', hint: 'Training 3-5 days a week', factor: 1.55 },
  active: { label: 'Very active', hint: 'Training 6-7 days a week', factor: 1.725 },
  athlete: { label: 'Athlete', hint: 'Twice-daily or physical job', factor: 1.9 },
}

export interface TdeeInput {
  sex: Sex
  age: number
  /** Kilograms. */
  weight: number
  /** Centimeters. */
  height: number
  activity: ActivityLevel
}

/**
 * Mifflin-St Jeor's sex term is a flat offset, and the equation was only ever
 * fitted to male and female. `unspecified` takes the midpoint of the two: a
 * deliberate compromise rather than a derived figure, so the estimate stays
 * usable without asserting either. Expect it to sit ~83 cal from both.
 */
export const SEX_OFFSET: Record<Sex, number> = {
  male: 5,
  female: -161,
  unspecified: -78,
}

export const SEX_LABELS: Record<Sex, string> = {
  male: 'Male',
  female: 'Female',
  unspecified: 'Prefer not to say',
}

export function restingRate({ sex, age, weight, height }: TdeeInput): number {
  return 10 * weight + 6.25 * height - 5 * age + SEX_OFFSET[sex]
}

export function totalExpenditure(input: TdeeInput): number {
  return restingRate(input) * ACTIVITY[input.activity].factor
}

/*
  There was a `targetCalories`/`suggestedMacros` pair here, driven by a cut /
  maintain / lean-bulk "objective". The weight goal owns that decision now —
  it is the direction and pace — and having both meant two controls for one
  choice, quietly disagreeing. What they emitted is derived in lib/goals from
  the goal itself: calories from the rate, protein from the pace.
*/

export const LB_PER_KG = 2.20462
export const CM_PER_IN = 2.54
