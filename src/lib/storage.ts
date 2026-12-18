import {
  ACTIVITY_LEVELS,
  atLeast,
  atMost,
  EMPTY_BODY,
  FITNESS_FOCUSES,
  NO_GOAL,
  PROFILE_COLORS,
  type ActivityLevel,
  type AppState,
  type Body,
  type FitnessFocus,
  type Goals,
  type Ingredient,
  type MacroGoal,
  type Meal,
  type MealPlan,
  type Profile,
  type ProfileColor,
  type WeightEntry,
  type WeightGoal,
} from '../types'
import { MACRO_KEYS } from './macros'
import { buildSeedState } from '../data/seed'
import { id } from './format'

const KEY = 'macro-planner:v1'

function isMacroGoal(value: unknown): value is MacroGoal {
  if (!value || typeof value !== 'object') return false
  const g = value as Partial<MacroGoal>
  const ok = (v: unknown) => v === null || typeof v === 'number'
  return ok(g.min) && ok(g.max)
}

/**
 * Goals used to be a single number per macro. Saves from that version are
 * converted the way those numbers were actually being used: a ceiling on
 * energy, carbs and fat, a floor on protein.
 */
function migrateGoals(raw: unknown): Goals | null {
  if (!raw || typeof raw !== 'object') return null
  const source = raw as Record<string, unknown>

  if (MACRO_KEYS.every((key) => isMacroGoal(source[key]))) {
    return Object.fromEntries(MACRO_KEYS.map((key) => [key, source[key]])) as Goals
  }

  if (MACRO_KEYS.every((key) => typeof source[key] === 'number')) {
    return {
      calories: atMost(source.calories as number),
      protein: atLeast(source.protein as number),
      carbs: atMost(source.carbs as number),
      fat: atMost(source.fat as number),
    }
  }

  return null
}

/** A save written before profiles existed: one person's data, held flat. */
interface LegacyState {
  ingredients?: unknown
  meals?: unknown
}

function isWeightEntry(value: unknown): value is WeightEntry {
  if (!value || typeof value !== 'object') return false
  const w = value as Partial<WeightEntry>
  return (
    typeof w.id === 'string' &&
    typeof w.kg === 'number' &&
    Number.isFinite(w.kg) &&
    typeof w.at === 'string' &&
    !Number.isNaN(Date.parse(w.at))
  )
}

/** Has the profiles wrapper — i.e. was written by this version or later. */
function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  return Array.isArray(s.profiles) && Array.isArray(s.ingredients) && Array.isArray(s.meals)
}

/** Flat, pre-profiles, but otherwise a real save worth keeping. */
function isLegacyState(value: unknown): value is LegacyState {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  return (
    !Array.isArray(s.profiles) &&
    migrateGoals(s.goals) !== null &&
    Array.isArray(s.ingredients) &&
    Array.isArray(s.meals) &&
    Array.isArray(s.plans)
  )
}

function normalizeBody(raw: unknown): Body {
  if (!raw || typeof raw !== 'object') return EMPTY_BODY
  const b = raw as Record<string, unknown>
  const heightCm = typeof b.heightCm === 'number' && Number.isFinite(b.heightCm) && b.heightCm > 0
  return {
    sex: b.sex === 'male' || b.sex === 'female' ? b.sex : 'unspecified',
    dob: typeof b.dob === 'string' && !Number.isNaN(Date.parse(b.dob)) ? b.dob : null,
    heightCm: heightCm ? (b.heightCm as number) : null,
    // Predates the field, or unrecognisable: the middle of the range, which is
    // what the page assumed back when it held this itself.
    activity: ACTIVITY_LEVELS.includes(b.activity as ActivityLevel)
      ? (b.activity as ActivityLevel)
      : 'moderate',
  }
}

/**
 * Fills in anything a profile is missing, so a save from an older version still
 * loads: goals that predate bounds, and the body and focuses that predate
 * profiles. Anything unrecognisable is replaced, never allowed to propagate.
 */
/**
 * A goal is trusted only when every field it claims has the right type, and a
 * direction it does not recognise makes the whole goal suspect rather than
 * something to patch up — a wrong direction inverts the plan it produces.
 */
function normalizeWeightGoal(raw: unknown): WeightGoal | null {
  if (!raw || typeof raw !== 'object') return null
  const g = raw as Record<string, unknown>
  const num = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
  const base = {
    startKg: num(g.startKg),
    startedAt:
      typeof g.startedAt === 'string' && g.startedAt ? g.startedAt : new Date().toISOString(),
  }

  // Maintaining reads its middle from `holdKg`, falling back to the `targetKg`
  // that older saves put it in, from before the kinds were separate shapes.
  if (g.direction === 'maintain') {
    return {
      ...base,
      direction: 'maintain',
      holdKg: num(g.holdKg) ?? num(g.targetKg),
      toleranceKg: num(g.toleranceKg) ?? 1,
    }
  }

  if (g.direction !== 'lose' && g.direction !== 'gain') return null
  return {
    ...base,
    direction: g.direction,
    targetKg: num(g.targetKg),
    // A push goal always runs at some pace; an older save without one, or with
    // a value we no longer recognise, lands on the suggested middle.
    pace: g.pace === 'mild' || g.pace === 'medium' || g.pace === 'aggressive' ? g.pace : 'medium',
  }
}

function normalizeProfile(raw: unknown, index: number): Profile {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const migrated = migrateGoals(p.goals)
  const goals = Object.fromEntries(
    MACRO_KEYS.map((key) => [key, migrated?.[key] ?? NO_GOAL]),
  ) as Goals

  const plans = Array.isArray(p.plans) ? (p.plans as MealPlan[]) : []
  const activePlanId =
    typeof p.activePlanId === 'string' && plans.some((plan) => plan.id === p.activePlanId)
      ? p.activePlanId
      : (plans[0]?.id ?? null)

  return {
    id: typeof p.id === 'string' && p.id ? p.id : id('prof'),
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Profile ${index + 1}`,
    color: PROFILE_COLORS.includes(p.color as ProfileColor)
      ? (p.color as ProfileColor)
      : PROFILE_COLORS[index % PROFILE_COLORS.length],
    body: normalizeBody(p.body),
    weightGoal: normalizeWeightGoal(p.weightGoal),
    focuses: Array.isArray(p.focuses)
      ? (p.focuses.filter((f) => FITNESS_FOCUSES.includes(f as FitnessFocus)) as FitnessFocus[])
      : [],
    goals,
    plans,
    weights: Array.isArray(p.weights) ? p.weights.filter(isWeightEntry) : [],
    activePlanId,
    // US units are the default, so only an explicit metric preference overrides.
    units: p.units === 'metric' ? 'metric' : 'imperial',
  }
}

/**
 * A pre-profiles save is one person's data, so it becomes one profile rather
 * than being thrown away. The pantry and meals rise to the shared top level —
 * they were already shared in spirit — and everything personal moves inside.
 */
function migrateLegacy(raw: LegacyState): AppState {
  const profile = normalizeProfile({ ...raw, name: 'Me', color: 'blue' }, 0)
  return {
    profiles: [profile],
    activeProfileId: profile.id,
    ingredients: Array.isArray(raw.ingredients) ? (raw.ingredients as Ingredient[]) : [],
    meals: Array.isArray(raw.meals) ? (raw.meals as Meal[]) : [],
  }
}

function normalize(state: AppState): AppState {
  const profiles = state.profiles.map(normalizeProfile)
  // No profiles is a real state, not a fault: the app opens on setup instead.
  const activeProfileId = profiles.some((p) => p.id === state.activeProfileId)
    ? state.activeProfileId
    : (profiles[0]?.id ?? '')

  return {
    profiles,
    activeProfileId,
    ingredients: Array.isArray(state.ingredients) ? state.ingredients : [],
    meals: Array.isArray(state.meals) ? state.meals : [],
  }
}

/** Reads a save in either shape, upgrading the older one on the way through. */
function parseState(parsed: unknown): AppState | null {
  if (isAppState(parsed)) return normalize(parsed)
  if (isLegacyState(parsed)) return migrateLegacy(parsed)
  return null
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return buildSeedState()
    return parseState(JSON.parse(raw)) ?? buildSeedState()
  } catch {
    return buildSeedState()
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked (private window) — the session still works in memory.
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to do.
  }
}

export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2)
}

/** Parses a previously exported file, returning null when it is not one. */
export function importState(json: string): AppState | null {
  try {
    return parseState(JSON.parse(json))
  } catch {
    return null
  }
}
