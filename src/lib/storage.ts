import {
  atLeast,
  atMost,
  NO_GOAL,
  type AppState,
  type Goals,
  type MacroGoal,
  type UnitSystem,
  type WeightEntry,
} from '../types'
import { MACRO_KEYS } from './macros'
import { buildSeedState } from '../data/seed'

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

/** Shallow shape check — enough to reject stale or corrupt saves. */
function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  return (
    migrateGoals(s.goals) !== null &&
    Array.isArray(s.ingredients) &&
    Array.isArray(s.meals) &&
    Array.isArray(s.plans)
  )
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

/**
 * Fills in anything a save is missing, so a file written by an older version
 * still loads: goals that predate bounds, and the weight log and unit
 * preference that predate the tracker.
 */
function normalize(state: AppState): AppState {
  const migrated = migrateGoals(state.goals)
  const goals = Object.fromEntries(
    MACRO_KEYS.map((key) => [key, migrated?.[key] ?? NO_GOAL]),
  ) as Goals
  const weights = Array.isArray(state.weights) ? state.weights.filter(isWeightEntry) : []
  // US units are the default, so only an explicit metric preference overrides.
  const units: UnitSystem = state.units === 'metric' ? 'metric' : 'imperial'
  return { ...state, goals, weights, units }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return buildSeedState()
    const parsed: unknown = JSON.parse(raw)
    if (!isAppState(parsed)) return buildSeedState()
    return normalize(parsed)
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
    const parsed: unknown = JSON.parse(json)
    return isAppState(parsed) ? normalize(parsed) : null
  } catch {
    return null
  }
}
