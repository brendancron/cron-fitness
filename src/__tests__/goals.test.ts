import { describe, expect, it } from 'vitest'
import {
  dailyEnergyDelta,
  healthyWeightRange,
  observedRate,
  rateVerdict,
  resolveGoal,
  signedRate,
  type WeightGoal,
} from '../lib/goals'
import { withTrend } from '../lib/weight'
import type { WeightEntry } from '../types'

const NOW = new Date('2026-12-15T12:00:00Z')

function goal(patch: Partial<WeightGoal> = {}): WeightGoal {
  return {
    direction: 'lose',
    targetKg: null,
    rateKgPerWeek: null,
    byDate: null,
    toleranceKg: 1,
    startKg: null,
    startedAt: NOW.toISOString(),
    ...patch,
  }
}

describe('signedRate', () => {
  it('takes its sign from the direction, not the number', () => {
    expect(signedRate({ direction: 'lose', rateKgPerWeek: 0.45 })).toBeCloseTo(-0.45, 5)
    expect(signedRate({ direction: 'gain', rateKgPerWeek: 0.45 })).toBeCloseTo(0.45, 5)
    // A magnitude typed with a stray minus still means what the direction says.
    expect(signedRate({ direction: 'lose', rateKgPerWeek: -0.45 })).toBeCloseTo(-0.45, 5)
    expect(signedRate({ direction: 'maintain', rateKgPerWeek: 0.45 })).toBe(0)
    expect(signedRate({ direction: 'lose', rateKgPerWeek: null })).toBeNull()
  })
})

describe('dailyEnergyDelta', () => {
  it('turns a rate into the calorie figure a plan can use', () => {
    // A pound a week is the familiar ~500 kcal/day deficit.
    expect(dailyEnergyDelta(-0.4536)).toBeCloseTo(-498.9, 0)
    expect(dailyEnergyDelta(0.4536)).toBeCloseTo(498.9, 0)
    expect(dailyEnergyDelta(0)).toBe(0)
  })
})

describe('resolveGoal', () => {
  it('derives the date from a target and a rate', () => {
    const r = resolveGoal(goal({ targetKg: 80, rateKgPerWeek: 0.5 }), 86, NOW)
    expect(r.status).toBe('resolved')
    expect(r.remainingKg).toBeCloseTo(-6, 5)
    expect(r.weeks).toBeCloseTo(12, 5)
    expect(r.etaIso?.slice(0, 10)).toBe('2027-03-09')
  })

  it('derives the rate from a target and a date', () => {
    const r = resolveGoal(goal({ targetKg: 80, byDate: '2027-03-09' }), 86, NOW)
    expect(r.status).toBe('resolved')
    // Six kilos over the same twelve weeks is the same half-kilo a week.
    expect(r.rateKgPerWeek).toBeCloseTo(-0.5, 1)
  })

  it('calls a destination with neither speed nor deadline underdetermined', () => {
    // The point of the layer: this cannot produce a plan, and inventing a rate
    // to paper over it would be making up the person's mind for them.
    expect(resolveGoal(goal({ targetKg: 80 }), 86, NOW).status).toBe('underdetermined')
  })

  it('accepts a rate with no destination as open-ended', () => {
    const r = resolveGoal(goal({ rateKgPerWeek: 0.5 }), 86, NOW)
    expect(r.status).toBe('open-ended')
    expect(r.rateKgPerWeek).toBeCloseTo(-0.5, 5)
    expect(r.etaIso).toBeNull()
  })

  it('knows when the target is already met', () => {
    expect(resolveGoal(goal({ targetKg: 80, rateKgPerWeek: 0.5 }), 79, NOW).status).toBe('achieved')
    expect(
      resolveGoal(goal({ direction: 'gain', targetKg: 80, rateKgPerWeek: 0.2 }), 81, NOW).status,
    ).toBe('achieved')
  })

  it('treats a target already behind you as met, whichever way you are going', () => {
    // Wanting to gain to 80 from 86 is not a goal pointing the wrong way, it
    // is a goal already satisfied. Direction decides which side counts.
    expect(
      resolveGoal(goal({ direction: 'gain', targetKg: 80, rateKgPerWeek: 0.5 }), 86, NOW).status,
    ).toBe('achieved')
  })

  it('refuses to project a goal going nowhere', () => {
    const r = resolveGoal(goal({ targetKg: 80, rateKgPerWeek: 0 }), 86, NOW)
    expect(r.status).toBe('unreachable')
    expect(r.weeks).toBeNull()
  })

  it('treats a deadline in the past as unreachable', () => {
    expect(resolveGoal(goal({ targetKg: 80, byDate: '2026-01-01' }), 86, NOW).status).toBe(
      'unreachable',
    )
  })

  it('holds a maintain goal at zero rate', () => {
    const r = resolveGoal(goal({ direction: 'maintain', targetKg: 80 }), 81, NOW)
    expect(r.status).toBe('resolved')
    expect(r.rateKgPerWeek).toBe(0)
    expect(r.remainingKg).toBeCloseTo(-1, 5)
  })
})

describe('rateVerdict', () => {
  it('measures a rate against bodyweight, not in absolute terms', () => {
    // The same half-kilo a week asks more of a lighter person.
    expect(rateVerdict(-0.5, 100, 'lose')?.band).toBe('gentle')
    expect(rateVerdict(-0.5, 60, 'lose')?.band).toBe('typical')
    expect(rateVerdict(-0.5, 40, 'lose')?.band).toBe('brisk')
    expect(rateVerdict(-0.5, 30, 'lose')?.band).toBe('aggressive')
  })

  it('holds a gain to a much slower standard than a loss', () => {
    // 0.2 kg/wk at 80 kg is 0.25% — an ordinary lean gain, but barely half the
    // pace of an easy loss.
    expect(rateVerdict(0.2, 80, 'gain')?.band).toBe('typical')
    expect(rateVerdict(0.2, 80, 'lose')?.band).toBe('gentle')
    // The same rate that is gentle going down is brisk going up.
    expect(rateVerdict(0.3, 80, 'gain')?.band).toBe('brisk')
    expect(rateVerdict(0.3, 80, 'lose')?.band).toBe('gentle')
  })

  it('has nothing to say about maintaining or standing still', () => {
    expect(rateVerdict(0, 80, 'lose')).toBeNull()
    expect(rateVerdict(-0.5, 80, 'maintain')).toBeNull()
    expect(rateVerdict(-0.5, 0, 'lose')).toBeNull()
  })
})

describe('observedRate', () => {
  it('reports what the readings did, in the units the goal is set in', () => {
    const day = 86_400_000
    const start = new Date('2026-11-17T12:00:00Z').getTime()
    // Four weeks, a kilo down each week.
    const entries: WeightEntry[] = Array.from({ length: 29 }, (_, i) => ({
      id: `w${i}`,
      kg: 90 - i * (1 / 7),
      at: new Date(start + i * day).toISOString(),
    }))
    const rate = observedRate(withTrend(entries), 28)
    expect(rate).not.toBeNull()
    expect(rate!).toBeLessThan(0)
    expect(Math.abs(rate!)).toBeGreaterThan(0.5)
  })

  it('says nothing when there is not enough history', () => {
    expect(observedRate(withTrend([]), 28)).toBeNull()
  })
})

describe('healthyWeightRange', () => {
  it('turns the healthy BMI band into weights at a height', () => {
    const range = healthyWeightRange(180)
    expect(range).not.toBeNull()
    const [lo, hi] = range!
    expect(lo).toBeCloseTo(59.94, 1)
    expect(hi).toBeCloseTo(81, 1)
  })

  it('has no answer without a height', () => {
    expect(healthyWeightRange(0)).toBeNull()
  })
})
