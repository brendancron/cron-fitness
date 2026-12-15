import { describe, expect, it } from 'vitest'
import { atLeast, atMost, between, NO_GOAL, type Goals } from '../types'
import { anchorFrom, applyNumbers, GOAL_TEMPLATES, matchingTemplate } from '../lib/goalTemplates'
import { caloriesFromMacros, goalKind, MACRO_KEYS } from '../lib/macros'
import { buildSeedState } from '../data/seed'

const anchor = { calories: 2400, protein: 180 }
const byId = (id: string) => GOAL_TEMPLATES.find((t) => t.id === id)!

describe('the shipped default', () => {
  it('bounds calories and protein only, leaving carbs and fat free', () => {
    const goals = buildSeedState().profiles[0].goals
    expect(goals.calories).toEqual(atMost(2400))
    expect(goals.protein).toEqual(atLeast(180))
    expect(goals.carbs).toEqual(NO_GOAL)
    expect(goals.fat).toEqual(NO_GOAL)
  })

  it('is one of the offered starting points', () => {
    expect(matchingTemplate(buildSeedState().profiles[0].goals)?.id).toBe('energy-protein')
  })
})

describe('templates', () => {
  it('builds calories and protein only', () => {
    const goals = byId('energy-protein').build(anchor)
    expect(goals.calories).toEqual(atMost(2400))
    expect(goals.protein).toEqual(atLeast(180))
    expect(goals.carbs).toEqual(NO_GOAL)
    expect(goals.fat).toEqual(NO_GOAL)
  })

  it('adds a fat floor without touching carbs', () => {
    const goals = byId('energy-protein-fat-floor').build(anchor)
    expect(goalKind(goals.fat)).toBe('min')
    expect(goals.fat.min).toBeGreaterThan(0)
    expect(goals.carbs).toEqual(NO_GOAL)
  })

  it('bounds every macro in a full split, protein as a floor and the rest as ceilings', () => {
    const goals = byId('split-balanced').build(anchor)
    expect(goalKind(goals.calories)).toBe('max')
    expect(goalKind(goals.protein)).toBe('min')
    expect(goalKind(goals.carbs)).toBe('max')
    expect(goalKind(goals.fat)).toBe('max')
  })

  it('spends roughly the calorie anchor across a full split', () => {
    const goals = byId('split-balanced').build(anchor)
    const grams = { protein: goals.protein.min!, carbs: goals.carbs.max!, fat: goals.fat.max! }
    expect(caloriesFromMacros(grams)).toBeGreaterThan(2350)
    expect(caloriesFromMacros(grams)).toBeLessThan(2450)
  })

  it('clears everything for track-only', () => {
    const goals = byId('track-only').build(anchor)
    for (const key of MACRO_KEYS) expect(goals[key]).toEqual(NO_GOAL)
  })

  it('always produces a goal for every macro', () => {
    for (const template of GOAL_TEMPLATES) {
      const goals = template.build(anchor)
      for (const key of MACRO_KEYS) expect(goals[key]).toBeDefined()
    }
  })

  it('each template is recognized as its own shape', () => {
    for (const template of GOAL_TEMPLATES) {
      expect(matchingTemplate(template.build(anchor))?.id).toBe(template.id)
    }
  })

  it('recognizes no template for a hand-rolled shape', () => {
    const custom: Goals = { calories: atMost(2400), protein: between(170, 200), carbs: NO_GOAL, fat: NO_GOAL }
    expect(matchingTemplate(custom)).toBeNull()
  })

  it('tells the two full splits apart, which share a shape', () => {
    expect(matchingTemplate(byId('split-balanced').build(anchor))?.id).toBe('split-balanced')
    expect(matchingTemplate(byId('split-lower-carb').build(anchor))?.id).toBe('split-lower-carb')
  })

  it('still matches a figure-free template after the figures change', () => {
    // "Calories and protein only" defines a shape, not amounts, so any pair of
    // figures in that shape is still that starting point.
    const goals = byId('energy-protein').build(anchor)
    expect(matchingTemplate({ ...goals, protein: atLeast(210) })?.id).toBe('energy-protein')
  })

  it('stops claiming a split once one of its derived figures is edited', () => {
    const goals = byId('split-balanced').build(anchor)
    expect(matchingTemplate({ ...goals, carbs: atMost(300) })).toBeNull()
  })
})

describe('anchorFrom', () => {
  it('keeps the figures already set when switching shape', () => {
    const goals: Goals = { calories: atMost(1900), protein: atLeast(210), carbs: NO_GOAL, fat: NO_GOAL }
    expect(anchorFrom(goals)).toEqual({ calories: 1900, protein: 210 })

    const switched = byId('split-balanced').build(anchorFrom(goals))
    expect(switched.calories).toEqual(atMost(1900))
  })

  it('falls back when a macro is untargeted', () => {
    const goals: Goals = { calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: NO_GOAL }
    expect(anchorFrom(goals, { calories: 2000, protein: 150 })).toEqual({ calories: 2000, protein: 150 })
  })
})

describe('applyNumbers', () => {
  const figures = { calories: 2100, protein: 165, carbs: 200, fat: 70 }

  it('never adds a bound to a macro left deliberately free', () => {
    const goals: Goals = { calories: atMost(2400), protein: atLeast(180), carbs: NO_GOAL, fat: NO_GOAL }
    const next = applyNumbers(goals, figures)
    expect(next.carbs).toEqual(NO_GOAL)
    expect(next.fat).toEqual(NO_GOAL)
  })

  it('updates the figure inside each existing bound, keeping its direction', () => {
    const goals: Goals = { calories: atMost(2400), protein: atLeast(180), carbs: NO_GOAL, fat: NO_GOAL }
    const next = applyNumbers(goals, figures)
    expect(next.calories).toEqual(atMost(2100))
    expect(next.protein).toEqual(atLeast(165))
  })

  it('does not flip a floor into a ceiling or the reverse', () => {
    const goals: Goals = { calories: atLeast(1800), protein: atMost(200), carbs: NO_GOAL, fat: NO_GOAL }
    const next = applyNumbers(goals, figures)
    expect(goalKind(next.calories)).toBe('min')
    expect(goalKind(next.protein)).toBe('max')
  })

  it('recenters a range and keeps its band width proportional', () => {
    const goals: Goals = { calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: between(63, 77) }
    const next = applyNumbers(goals, figures)
    // The original band is +/- 10% around 70; the new one is +/- 10% around 70.
    expect(next.fat.min).toBe(63)
    expect(next.fat.max).toBe(77)
  })

  it('changes nothing at all when no bound is set', () => {
    const goals: Goals = { calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: NO_GOAL }
    expect(applyNumbers(goals, figures)).toEqual(goals)
  })
})
