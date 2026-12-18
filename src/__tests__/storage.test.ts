import { beforeEach, describe, expect, it } from 'vitest'
import { exportState, importState, loadState, saveState } from '../lib/storage'
import { buildDemoState } from './fixtures'
import { activeProfileOf } from '../lib/profiles'
import { atLeast, atMost, NO_GOAL, type AppState } from '../types'

const KEY = 'macro-planner:v1'

const me = (s: AppState) => {
  const found = activeProfileOf(s.profiles, s.activeProfileId)
  if (!found) throw new Error('expected an active profile')
  return found
}

/** A save in the shape used before profiles existed: one person, held flat. */
const legacyFlat = {
  goals: { calories: 2400, protein: 180, carbs: 250, fat: 70 },
  ingredients: [],
  meals: [],
  plans: [],
  activePlanId: null,
}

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
  it('falls back to the starter state when nothing is saved', () => {
    expect(loadState().meals.length).toBeGreaterThan(0)
  })

  it('starts a fresh browser with nobody, so setup opens first', () => {
    expect(loadState().profiles).toEqual([])
    expect(loadState().activeProfileId).toBe('')
  })

  it('round-trips a save', () => {
    const state = buildDemoState()
    state.profiles[0].goals.protein = atLeast(210)
    saveState(state)
    expect(me(loadState()).goals.protein).toEqual(atLeast(210))
  })

  it('falls back to the seed on corrupt JSON', () => {
    localStorage.setItem(KEY, '{not json')
    expect(loadState().profiles).toEqual([])
  })

  it('falls back to the seed on a save of the wrong shape', () => {
    localStorage.setItem(KEY, JSON.stringify({ goals: 'nope' }))
    expect(loadState().meals.length).toBeGreaterThan(0)
  })
})

describe('migrating a save that predates profiles', () => {
  it('turns a lone save into one profile', () => {
    localStorage.setItem(KEY, JSON.stringify(legacyFlat))
    const loaded = loadState()
    expect(loaded.profiles).toHaveLength(1)
    expect(loaded.activeProfileId).toBe(loaded.profiles[0].id)
    expect(loaded.profiles[0].name).toBe('Me')
  })

  it('moves the personal data inside and leaves the pantry shared', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...legacyFlat,
        ingredients: [{ id: 'i1', name: 'Oats', servingSize: 1, servingUnit: 'cup', calories: 300, protein: 10, carbs: 50, fat: 5, fiber: 8 }],
        meals: [{ id: 'm', name: 'Kept', items: [] }],
        plans: [{ id: 'p1', name: 'Weekday', entries: [] }],
        activePlanId: 'p1',
        weights: [{ id: 'w1', kg: 82, at: '2026-01-01T07:00:00.000Z' }],
        units: 'metric',
      }),
    )
    const loaded = loadState()

    // Shared, so they stay at the top level.
    expect(loaded.ingredients).toHaveLength(1)
    expect(loaded.meals).toEqual([{ id: 'm', name: 'Kept', items: [] }])

    // Personal, so they move into the profile.
    expect(me(loaded).plans).toHaveLength(1)
    expect(me(loaded).activePlanId).toBe('p1')
    expect(me(loaded).weights).toHaveLength(1)
    expect(me(loaded).units).toBe('metric')
  })

  it('still reads goals that predate bounds', () => {
    localStorage.setItem(KEY, JSON.stringify(legacyFlat))
    const goals = me(loadState()).goals
    expect(goals.calories).toEqual(atMost(2400))
    expect(goals.protein).toEqual(atLeast(180))
    expect(goals.carbs).toEqual(atMost(250))
    expect(goals.fat).toEqual(atMost(70))
  })

  it('gives the migrated profile an empty body rather than inventing one', () => {
    localStorage.setItem(KEY, JSON.stringify(legacyFlat))
    // Activity is the exception: there is no "unset" for it, and the estimator
    // needs a factor, so a save that predates the field lands in the middle.
    expect(me(loadState()).body).toEqual({
      sex: 'unspecified',
      dob: null,
      heightCm: null,
      activity: 'moderate',
    })
    expect(me(loadState()).focuses).toEqual([])
  })

  it('keeps an activity level it recognises and replaces one it does not', () => {
    const withBody = (activity: unknown) => ({
      ...legacyFlat,
      profiles: undefined,
      body: { sex: 'male', dob: '1990-01-01', heightCm: 180, activity },
    })
    localStorage.setItem(KEY, JSON.stringify(withBody('athlete')))
    expect(me(loadState()).body.activity).toBe('athlete')
    localStorage.setItem(KEY, JSON.stringify(withBody('extremely')))
    expect(me(loadState()).body.activity).toBe('moderate')
  })
})

describe('repairing a profiles save', () => {
  it('leaves a healthy save alone', () => {
    const state = buildDemoState()
    localStorage.setItem(KEY, JSON.stringify(state))
    expect(loadState()).toEqual(state)
  })

  it('fills in a goal the save is missing', () => {
    const state = buildDemoState()
    state.profiles[0].goals = { calories: atMost(2000), protein: atLeast(150), fat: NO_GOAL } as never
    localStorage.setItem(KEY, JSON.stringify(state))
    expect(me(loadState()).goals.carbs).toEqual(NO_GOAL)
  })

  it('falls back to US units unless metric was chosen', () => {
    const state = buildDemoState()
    const { units: _u, ...profileWithoutUnits } = state.profiles[0]
    localStorage.setItem(KEY, JSON.stringify({ ...state, profiles: [profileWithoutUnits] }))
    expect(me(loadState()).units).toBe('imperial')
  })

  it('drops reading entries that are not usable', () => {
    const state = buildDemoState()
    state.profiles[0].weights = [
      { id: 'ok', kg: 82, at: '2026-01-01T07:00:00.000Z' },
      { id: 'bad-date', kg: 82, at: 'whenever' },
      { id: 'bad-mass', kg: 'heavy', at: '2026-01-01T07:00:00.000Z' },
      null,
    ] as never
    localStorage.setItem(KEY, JSON.stringify(state))
    expect(me(loadState()).weights.map((w) => w.id)).toEqual(['ok'])
  })

  it('discards focuses and colors it does not recognise', () => {
    const state = buildDemoState()
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...state,
        profiles: [{ ...state.profiles[0], color: 'chartreuse', focuses: ['lose-fat', 'become-a-bird'] }],
      }),
    )
    expect(me(loadState()).focuses).toEqual(['lose-fat'])
    expect(me(loadState()).color).toBe('rose')
  })

  it('points activeProfileId at a real profile when it dangles', () => {
    const state = buildDemoState()
    localStorage.setItem(KEY, JSON.stringify({ ...state, activeProfileId: 'gone' }))
    expect(loadState().activeProfileId).toBe(state.profiles[0].id)
  })

  it('keeps an empty roster rather than inventing someone', () => {
    const state = buildDemoState()
    localStorage.setItem(KEY, JSON.stringify({ ...state, profiles: [], activeProfileId: '' }))
    const loaded = loadState()
    expect(loaded.profiles).toEqual([])
    expect(loaded.activeProfileId).toBe('')
    // The shared pantry survives, so setup is not starting from nothing.
    expect(loaded.ingredients.length).toBeGreaterThan(0)
  })

  it('keeps several profiles apart', () => {
    const state = buildDemoState()
    const second = { ...state.profiles[0], id: 'prof_2', name: 'Sam', weights: [] }
    localStorage.setItem(KEY, JSON.stringify({ ...state, profiles: [state.profiles[0], second], activeProfileId: 'prof_2' }))
    const loaded = loadState()
    expect(loaded.profiles.map((p) => p.name)).toEqual(['Me', 'Sam'])
    expect(me(loaded).weights).toEqual([])
    expect(loaded.profiles[0].weights.length).toBeGreaterThan(0)
  })
})

describe('export and import', () => {
  it('round-trips through the export format', () => {
    const state = buildDemoState()
    expect(importState(exportState(state))).toEqual(state)
  })

  it('migrates a legacy export on import', () => {
    const json = JSON.stringify({ ...legacyFlat, goals: { calories: 1800, protein: 140, carbs: 180, fat: 60 } })
    const imported = importState(json)
    expect(imported).not.toBeNull()
    expect(me(imported!).goals.protein).toEqual(atLeast(140))
  })

  it('rejects a file that is not a planner export', () => {
    expect(importState('{"hello":"world"}')).toBeNull()
    expect(importState('nonsense')).toBeNull()
  })
})
