import {
  atLeast,
  atMost,
  EMPTY_BODY,
  NO_GOAL,
  PROFILE_COLORS,
  type Body,
  type FitnessFocus,
  type Profile,
  type ProfileColor,
  type UnitSystem,
} from '../types'
import { id } from './format'

/** Label per focus. Order follows FITNESS_FOCUSES. */
export const FOCUS_LABELS: Record<FitnessFocus, string> = {
  'lose-fat': 'Lose fat',
  'gain-muscle': 'Gain muscle',
  'gain-strength': 'Get stronger',
  'improve-endurance': 'Build endurance',
  'get-in-shape': 'Get in shape',
  maintain: 'Maintain',
}

/**
 * The letter in the avatar. First character of the trimmed name, uppercased;
 * a name that is only punctuation or emoji falls back to a dot rather than
 * rendering an empty circle.
 */
export function initialOf(name: string): string {
  const first = [...name.trim()][0]
  return first ? first.toUpperCase() : '·'
}

/**
 * Whole years from a date of birth, in local time. Null when there is no date
 * or the date is in the future, so a bad value never becomes a negative age.
 */
export function ageFrom(dob: string | null, now: Date = new Date()): number | null {
  if (!dob) return null
  const born = new Date(`${dob}T00:00:00`)
  if (Number.isNaN(born.getTime())) return null

  let age = now.getFullYear() - born.getFullYear()
  const monthDiff = now.getMonth() - born.getMonth()
  // Birthday not yet reached this year.
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < born.getDate())) age -= 1
  return age >= 0 ? age : null
}

/** The color least used by existing profiles, so a new one looks distinct. */
export function suggestColor(existing: Profile[]): ProfileColor {
  const taken = new Set(existing.map((p) => p.color))
  return PROFILE_COLORS.find((c) => !taken.has(c)) ?? PROFILE_COLORS[existing.length % PROFILE_COLORS.length]
}

export interface NewProfileInput {
  name: string
  color: ProfileColor
  body?: Body
  focuses?: FitnessFocus[]
  units?: Profile['units']
}

/**
 * A profile starts with the same default bounds the app ships with — a calorie
 * ceiling and a protein floor, carbs and fat counted but free. Plans and
 * weigh-ins start empty: they are the things that make a profile someone's own.
 */
export function createProfile(input: NewProfileInput): Profile {
  return {
    id: id('prof'),
    name: input.name.trim() || 'Unnamed',
    color: input.color,
    body: input.body ?? EMPTY_BODY,
    focuses: input.focuses ?? [],
    goals: {
      calories: atMost(2400),
      protein: atLeast(180),
      carbs: NO_GOAL,
      fat: NO_GOAL,
    },
    weightGoal: null,
    plans: [],
    activePlanId: null,
    weights: [],
    units: input.units ?? 'imperial',
  }
}

/** The active profile, the first as a fallback, or null when nobody exists yet. */
export function activeProfileOf(profiles: Profile[], activeId: string): Profile | null {
  return profiles.find((p) => p.id === activeId) ?? profiles[0] ?? null
}

/* --- The editable shape behind the create and edit forms. --- */

export interface ProfileDraft {
  name: string
  color: ProfileColor
  body: Body
  focuses: FitnessFocus[]
  units: UnitSystem
  /** Becomes the profile's first weigh-in. Null leaves the log empty. */
  startWeightKg: number | null
}

export function emptyDraft(color: ProfileColor, units: UnitSystem): ProfileDraft {
  return { name: '', color, body: { ...EMPTY_BODY }, focuses: [], units, startWeightKg: null }
}

export function draftFrom(profile: Profile, startWeightKg: number | null): ProfileDraft {
  return {
    name: profile.name,
    color: profile.color,
    body: { ...profile.body },
    focuses: [...profile.focuses],
    units: profile.units,
    startWeightKg,
  }
}
