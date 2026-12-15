/** Mifflin-St Jeor resting metabolic rate, with activity and goal multipliers. */

import type { Sex } from '../types'

export type { Sex }
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete'
export type Objective = 'cut' | 'maintain' | 'lean-bulk'

export const ACTIVITY: Record<ActivityLevel, { label: string; hint: string; factor: number }> = {
  sedentary: { label: 'Sedentary', hint: 'Desk work, little exercise', factor: 1.2 },
  light: { label: 'Lightly active', hint: 'Training 1-3 days a week', factor: 1.375 },
  moderate: { label: 'Moderately active', hint: 'Training 3-5 days a week', factor: 1.55 },
  active: { label: 'Very active', hint: 'Training 6-7 days a week', factor: 1.725 },
  athlete: { label: 'Athlete', hint: 'Twice-daily or physical job', factor: 1.9 },
}

export const OBJECTIVE: Record<Objective, { label: string; hint: string; delta: number }> = {
  cut: { label: 'Cut', hint: '-20% energy', delta: -0.2 },
  maintain: { label: 'Maintain', hint: 'Match expenditure', delta: 0 },
  'lean-bulk': { label: 'Lean bulk', hint: '+10% energy', delta: 0.1 },
}

export interface TdeeInput {
  sex: Sex
  age: number
  /** Kilograms. */
  weight: number
  /** Centimeters. */
  height: number
  activity: ActivityLevel
  objective: Objective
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

export function targetCalories(input: TdeeInput): number {
  return Math.round((totalExpenditure(input) * (1 + OBJECTIVE[input.objective].delta)) / 10) * 10
}

/**
 * Protein anchored to bodyweight (1.8 g/kg cutting, 1.6 g/kg otherwise), fat
 * held at 25% of energy, and carbs given whatever energy is left.
 */
export function suggestedMacros(input: TdeeInput) {
  const calories = targetCalories(input)
  const protein = Math.round(input.weight * (input.objective === 'cut' ? 1.8 : 1.6))
  const fat = Math.round((calories * 0.25) / 9)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return { calories, protein, carbs, fat }
}

export const LB_PER_KG = 2.20462
export const CM_PER_IN = 2.54
