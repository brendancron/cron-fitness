import { describe, expect, it } from 'vitest'
import { reducer, type Action } from '../state/reducer'
import { buildDemoState } from './fixtures'
import { activeProfileOf, ageFrom, createProfile, initialOf, suggestColor } from '../lib/profiles'
import { atMost, type AppState } from '../types'

function run(state: AppState, ...actions: Action[]): AppState {
  return actions.reduce(reducer, state)
}

const me = (s: AppState) => {
  const found = activeProfileOf(s.profiles, s.activeProfileId)
  if (!found) throw new Error('expected an active profile')
  return found
}
const seed = buildDemoState()

const addSam: Action = { type: 'profile/add', input: { name: 'Sam', color: 'rose' } }

describe('initials', () => {
  it('takes the first letter, uppercased', () => {
    expect(initialOf('Brendan')).toBe('B')
    expect(initialOf('  sam ')).toBe('S')
  })

  it('never renders an empty circle', () => {
    expect(initialOf('')).toBe('·')
    expect(initialOf('   ')).toBe('·')
  })
})

describe('age from date of birth', () => {
  const now = new Date('2026-12-15T12:00:00')

  it('counts whole years', () => {
    expect(ageFrom('1990-12-15', now)).toBe(36)
    expect(ageFrom('1990-06-01', now)).toBe(36)
  })

  it('does not count a birthday that has not arrived', () => {
    expect(ageFrom('1990-12-16', now)).toBe(35)
  })

  it('returns null rather than a wrong number', () => {
    expect(ageFrom(null, now)).toBeNull()
    expect(ageFrom('not-a-date', now)).toBeNull()
    expect(ageFrom('2030-01-01', now)).toBeNull()
  })
})

describe('colors', () => {
  it('suggests one nobody is using', () => {
    const taken = createProfile({ name: 'A', color: 'rose' })
    expect(suggestColor([taken])).not.toBe('rose')
  })
})

describe('adding a profile', () => {
  it('appends it and switches to it', () => {
    const next = run(seed, addSam)
    expect(next.profiles).toHaveLength(2)
    expect(me(next).name).toBe('Sam')
  })

  it('starts empty, so nothing of the first person leaks in', () => {
    const next = run(seed, addSam)
    expect(me(next).weights).toEqual([])
    expect(me(next).plans).toEqual([])
    expect(me(seed).weights.length).toBeGreaterThan(0)
  })

  it('records a starting weight as a real first weigh-in', () => {
    const next = run(seed, { ...addSam, startWeightKg: 74.5 } as Action)
    expect(me(next).weights).toHaveLength(1)
    expect(me(next).weights[0].kg).toBe(74.5)
  })

  it('leaves the log empty when no weight is given', () => {
    expect(me(run(seed, addSam)).weights).toEqual([])
  })
})

describe('removing a profile', () => {
  it('allows deleting the last one, returning the app to setup', () => {
    const next = run(seed, { type: 'profile/remove', id: seed.profiles[0].id })
    expect(next.profiles).toEqual([])
    expect(next.activeProfileId).toBe('')
    // The shared pantry is not personal, so it stays.
    expect(next.ingredients.length).toBeGreaterThan(0)
  })

  it('moves off a deleted profile rather than dangling', () => {
    const two = run(seed, addSam)
    const next = run(two, { type: 'profile/remove', id: me(two).id })
    expect(next.profiles).toHaveLength(1)
    expect(next.activeProfileId).toBe(next.profiles[0].id)
  })
})

describe('switching profiles', () => {
  it('ignores an id nobody has', () => {
    expect(run(seed, { type: 'profile/setActive', id: 'nope' })).toBe(seed)
  })
})

describe('what is personal and what is shared', () => {
  const two = run(seed, addSam)
  const firstId = seed.profiles[0].id

  it('keeps weigh-ins to the profile that logged them', () => {
    const next = run(two, { type: 'weight/add', kg: 70, at: '2026-02-01T08:00:00.000Z' })
    expect(me(next).weights).toHaveLength(1)
    expect(next.profiles.find((p) => p.id === firstId)!.weights).toEqual(seed.profiles[0].weights)
  })

  it('keeps goals to the profile that set them', () => {
    const goals = { ...me(two).goals, calories: atMost(1800) }
    const next = run(two, { type: 'goals/set', goals })
    expect(me(next).goals.calories).toEqual(atMost(1800))
    expect(next.profiles.find((p) => p.id === firstId)!.goals.calories).toEqual(atMost(2400))
  })

  it('keeps the unit preference per person', () => {
    const next = run(two, { type: 'units/set', units: 'metric' })
    expect(me(next).units).toBe('metric')
    expect(next.profiles.find((p) => p.id === firstId)!.units).toBe('imperial')
  })

  it('shares the pantry, whoever adds to it', () => {
    const next = run(two, {
      type: 'ingredient/add',
      ingredient: { name: 'Kefir', servingSize: 1, servingUnit: 'cup', calories: 104, protein: 9, carbs: 12, fat: 2.5, fiber: 0 },
    })
    expect(next.ingredients.length).toBe(seed.ingredients.length + 1)
    // Shared means shared: it is not stored under whoever typed it.
    expect(next.profiles.every((p) => !('ingredients' in p))).toBe(true)
  })

  it('clears a deleted meal from every profile plan, not just the current one', () => {
    const mealId = seed.meals[0].id
    // Give Sam a plan that uses the same shared meal.
    const withPlan = run(
      two,
      { type: 'plan/add', name: 'Sam day' },
      { type: 'plan/addEntry', planId: '', mealId, slot: 'Lunch' },
    )
    const samPlanId = me(withPlan).plans[0].id
    const seeded = run(withPlan, { type: 'plan/addEntry', planId: samPlanId, mealId, slot: 'Lunch' })
    expect(me(seeded).plans[0].entries.length).toBeGreaterThan(0)

    const next = run(seeded, { type: 'meal/remove', id: mealId })
    for (const profile of next.profiles) {
      for (const plan of profile.plans) {
        expect(plan.entries.some((e) => e.mealId === mealId)).toBe(false)
      }
    }
  })
})
