import { beforeEach, describe, expect, it } from 'vitest'
import { exportState, importState, loadState, saveState } from '../lib/storage'
import { buildSeedState } from '../data/seed'
import { atLeast, atMost, NO_GOAL } from '../types'

const KEY = 'macro-planner:v1'

beforeEach(() => {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    },
  })
})

describe('loadState', () => {
  it('falls back to the seed when nothing is saved', () => {
    expect(loadState().meals.length).toBeGreaterThan(0)
  })

  it('round-trips a save', () => {
    const state = buildSeedState()
    state.goals.protein = atLeast(210)
    saveState(state)
    expect(loadState().goals.protein).toEqual(atLeast(210))
  })

  it('falls back to the seed on corrupt JSON', () => {
    localStorage.setItem(KEY, '{not json')
    expect(loadState().goals).toEqual(buildSeedState().goals)
  })

  it('falls back to the seed on a save of the wrong shape', () => {
    localStorage.setItem(KEY, JSON.stringify({ goals: 'nope' }))
    expect(loadState().meals.length).toBeGreaterThan(0)
  })
})

describe('migrating saves that predate bounds', () => {
  /** The old format stored one number per macro. */
  const legacy = {
    goals: { calories: 2400, protein: 180, carbs: 250, fat: 70 },
    ingredients: [],
    meals: [],
    plans: [],
    activePlanId: null,
  }

  it('reads those numbers the way they were being used', () => {
    localStorage.setItem(KEY, JSON.stringify(legacy))
    const goals = loadState().goals
    expect(goals.calories).toEqual(atMost(2400))
    expect(goals.protein).toEqual(atLeast(180))
    expect(goals.carbs).toEqual(atMost(250))
    expect(goals.fat).toEqual(atMost(70))
  })

  it('keeps the rest of the save intact', () => {
    localStorage.setItem(KEY, JSON.stringify({ ...legacy, meals: [{ id: 'm', name: 'Kept', items: [] }] }))
    expect(loadState().meals).toEqual([{ id: 'm', name: 'Kept', items: [] }])
  })

  it('leaves a save that already uses bounds alone', () => {
    const state = buildSeedState()
    localStorage.setItem(KEY, JSON.stringify(state))
    expect(loadState().goals).toEqual(state.goals)
  })

  it('fills in a goal the save is missing', () => {
    const state = buildSeedState()
    const partial = { ...state, goals: { calories: atMost(2000), protein: atLeast(150), fat: NO_GOAL } }
    localStorage.setItem(KEY, JSON.stringify(partial))
    expect(loadState().goals.carbs).toEqual(NO_GOAL)
  })
})

describe('saves that predate the weight tracker', () => {
  it('fills in an empty log and US units', () => {
    const state = buildSeedState()
    const { weights: _w, units: _u, ...withoutTracker } = state
    localStorage.setItem(KEY, JSON.stringify(withoutTracker))
    const loaded = loadState()
    expect(loaded.weights).toEqual([])
    expect(loaded.units).toBe('imperial')
  })

  it('keeps an explicit metric preference', () => {
    localStorage.setItem(KEY, JSON.stringify({ ...buildSeedState(), units: 'metric' }))
    expect(loadState().units).toBe('metric')
  })

  it('drops reading entries that are not usable', () => {
    const state = buildSeedState()
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...state,
        weights: [
          { id: 'ok', kg: 82, at: '2026-01-01T07:00:00.000Z' },
          { id: 'bad-date', kg: 82, at: 'whenever' },
          { id: 'bad-mass', kg: 'heavy', at: '2026-01-01T07:00:00.000Z' },
          null,
        ],
      }),
    )
    expect(loadState().weights.map((w) => w.id)).toEqual(['ok'])
  })
})

describe('export and import', () => {
  it('round-trips through the export format', () => {
    const state = buildSeedState()
    const imported = importState(exportState(state))
    expect(imported).toEqual(state)
  })

  it('migrates a legacy export on import', () => {
    const json = JSON.stringify({
      goals: { calories: 1800, protein: 140, carbs: 180, fat: 60 },
      ingredients: [], meals: [], plans: [], activePlanId: null,
    })
    expect(importState(json)?.goals.protein).toEqual(atLeast(140))
  })

  it('rejects a file that is not a planner export', () => {
    expect(importState('{"hello":"world"}')).toBeNull()
    expect(importState('nonsense')).toBeNull()
  })
})
