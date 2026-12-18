import { describe, expect, it } from 'vitest'
import {
  dailyEnergyDelta,
  PACE_LABELS,
  PACE_NOTES,
  PACES,
  paceOptions,
  healthyWeightRange,
  observedRate,
  paceRate,
  paceVerdict,
  PACE_PERCENT,
  macrosFromGoal,
  proteinFloor,
  rateFromCalories,
  PROTEIN_G_PER_KG,
  BASE_PROTEIN_G_PER_KG,
  recommendedGoal,
  resolveGoal,
  signedRate,
  type PushGoal,
} from '../lib/goals'
import { bandFor, bmiFrom } from '../lib/bmi'
import { withTrend } from '../lib/weight'
import { atLeast, atMost, NO_GOAL, type WeightEntry } from '../types'

const NOW = new Date('2026-12-15T12:00:00Z')

/** A push goal to vary. Maintain goals are built inline, being another shape. */
function goal(patch: Partial<PushGoal> = {}): PushGoal {
  return {
    direction: 'lose',
    targetKg: null,
    pace: 'medium',
    startKg: null,
    startedAt: NOW.toISOString(),
    ...patch,
  }
}

describe('signedRate', () => {
  it('takes its sign from the direction and its size from the body', () => {
    // 0.5% of 86 kg is 0.43 kg; the same pace on a lighter body is less.
    expect(signedRate({ direction: 'lose', pace: 'medium' }, 86)).toBeCloseTo(-0.43, 5)
    expect(signedRate({ direction: 'gain', pace: 'medium' }, 86)).toBeCloseTo(0.215, 5)
    // Maintaining has no rate to take a sign from, and the type says so: a
    // maintain goal cannot be passed here at all.
    expect(signedRate({ direction: 'lose', pace: 'medium' }, null)).toBeNull()
  })

  it('eases as the body gets lighter, which a fixed rate would not', () => {
    const start = signedRate({ direction: 'lose', pace: 'medium' }, 100)!
    const later = signedRate({ direction: 'lose', pace: 'medium' }, 80)!
    expect(Math.abs(later)).toBeLessThan(Math.abs(start))
    // Still the same share of bodyweight either way.
    expect(Math.abs(start) / 100).toBeCloseTo(Math.abs(later) / 80, 10)
  })
})

describe('paceRate', () => {
  it('holds a gain to half the share of a loss', () => {
    expect(PACE_PERCENT.gain.medium).toBe(PACE_PERCENT.lose.medium / 2)
    expect(paceRate('medium', 'gain', 80)).toBeCloseTo(0.2, 5)
    expect(paceRate('medium', 'lose', 80)).toBeCloseTo(-0.4, 5)
  })

  it('has no rate for maintaining or for a body of no weight', () => {
    expect(paceRate('medium', 'maintain', 80)).toBeNull()
    expect(paceRate('medium', 'lose', 0)).toBeNull()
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
  it('derives the date from a target and a pace', () => {
    // Medium loss is 0.5% of 86 kg, so 0.43 a week, so six kilos takes 14.
    const r = resolveGoal(goal({ targetKg: 80, pace: 'medium' }), 86, NOW)
    expect(r.status).toBe('resolved')
    expect(r.remainingKg).toBeCloseTo(-6, 5)
    expect(r.rateKgPerWeek).toBeCloseTo(-0.43, 5)
    expect(r.weeks).toBeCloseTo(13.95, 2)
    expect(r.etaIso?.slice(0, 7)).toBe('2027-03')
  })

  it('cannot be handed a destination with no pace', () => {
    // The layer's original worry is now a type error rather than a runtime
    // state: a push goal carries a pace by construction, so "a target with no
    // speed" has nowhere to live. What is left is a target with no weigh-in to
    // measure it from.
    expect(resolveGoal(goal({ targetKg: 80, pace: 'medium' }), null, NOW).status).toBe(
      'underdetermined',
    )
  })

  it('accepts a rate with no destination as open-ended', () => {
    const r = resolveGoal(goal({ pace: 'medium' }), 86, NOW)
    expect(r.status).toBe('open-ended')
    expect(r.rateKgPerWeek).toBeCloseTo(-0.43, 5)
    expect(r.etaIso).toBeNull()
  })

  it('knows when the target is already met', () => {
    expect(resolveGoal(goal({ targetKg: 80, pace: 'medium' }), 79, NOW).status).toBe('achieved')
    expect(
      resolveGoal(goal({ direction: 'gain', targetKg: 80, pace: 'medium' }), 81, NOW).status,
    ).toBe('achieved')
  })

  it('treats a target already behind you as met, whichever way you are going', () => {
    // Wanting to gain to 80 from 86 is not a goal pointing the wrong way, it
    // is a goal already satisfied. Direction decides which side counts.
    expect(
      resolveGoal(goal({ direction: 'gain', targetKg: 80, pace: 'medium' }), 86, NOW).status,
    ).toBe('achieved')
  })

  it('answers a maintain goal with in or out, not with a projection', () => {
    // A band is the one goal shape that can be checked today rather than on
    // arrival, so it reports where you are instead of when you will get there.
    const hold = { direction: 'maintain' as const, holdKg: 80, toleranceKg: 1, startKg: 80, startedAt: NOW.toISOString() }
    expect(resolveGoal(hold, 80.5, NOW).status).toBe('holding')
    expect(resolveGoal(hold, 81, NOW).status).toBe('holding')
    expect(resolveGoal(hold, 82, NOW).status).toBe('drifted')
    expect(resolveGoal(hold, 78, NOW).status).toBe('drifted')

    const r = resolveGoal(hold, 82, NOW)
    expect(r.bandKg).toEqual([79, 81])
    expect(r.rateKgPerWeek).toBe(0)
    expect(r.weeks).toBeNull()
    expect(r.etaIso).toBeNull()
  })

  it('cannot judge a band without a weight to judge', () => {
    const hold = { direction: 'maintain' as const, holdKg: 80, toleranceKg: 1, startKg: 80, startedAt: NOW.toISOString() }
    expect(resolveGoal(hold, null, NOW).status).toBe('underdetermined')
    expect(resolveGoal({ ...hold, holdKg: null }, 80, NOW).status).toBe('underdetermined')
  })
})

describe('recommendedGoal', () => {
  const TALL = 180

  it('recommends a target that reads back as healthy', () => {
    // The bands are half-open, so a target on the edge reads as the band above
    // it. Aiming at the edge made the recommendation describe itself as
    // overweight the moment its own BMI was shown.
    const r = recommendedGoal(TALL, 95)
    expect(r?.direction).toBe('lose')
    const bmi = bmiFrom(r!.targetKg, TALL)!
    expect(bmi).toBeLessThan(25)
    expect(bandFor(bmi).id).toBe('healthy')
  })

  it('does the same from below', () => {
    const r = recommendedGoal(TALL, 50)
    expect(r?.direction).toBe('gain')
    const bmi = bmiFrom(r!.targetKg, TALL)!
    expect(bmi).toBeGreaterThan(18.5)
    expect(bandFor(bmi).id).toBe('healthy')
  })

  it('still decides the direction from the true edges', () => {
    // Just outside the band is still outside, even though the target aimed at
    // sits a tenth of a point further in.
    const [lo, hi] = healthyWeightRange(TALL)!
    expect(recommendedGoal(TALL, hi + 0.01)?.direction).toBe('lose')
    expect(recommendedGoal(TALL, lo - 0.01)?.direction).toBe('gain')
    expect(recommendedGoal(TALL, (lo + hi) / 2)?.direction).toBe('maintain')
  })
})

describe('pace names and notes', () => {
  it('does not describe a fast gain in the language of a fast loss', () => {
    // The regression this guards: one shared set of notes meant a fast gain
    // read "harder on lean mass", which is backwards. Pushing a surplus is not
    // hard and does not cost lean mass; what suffers is what the gain is made
    // of.
    expect(PACE_NOTES.lose.aggressive).toMatch(/lean mass/)
    expect(PACE_NOTES.gain.aggressive).not.toMatch(/lean mass/)
    expect(PACE_NOTES.gain.aggressive).toMatch(/fat/)
  })

  it('names the paces differently in each direction', () => {
    expect(PACE_LABELS.lose.aggressive).toBe('Aggressive')
    expect(PACE_LABELS.gain.aggressive).toBe('Fast')
    PACES.forEach((pace) => {
      expect(PACE_LABELS.lose[pace]).not.toBe(PACE_LABELS.gain[pace])
    })
  })

  it('warns about the right thing past the fastest pace', () => {
    const fastLoss = paceVerdict(-2, 80, 'lose')
    const fastGain = paceVerdict(2, 80, 'gain')
    expect(fastLoss?.band).toBe('beyond')
    expect(fastGain?.band).toBe('beyond')
    expect(fastLoss?.note).not.toBe(fastGain?.note)
    expect(fastGain?.note).toMatch(/muscle/)
  })
})

describe('paceOptions', () => {
  it('gives every pace a finish date, so the date is what you choose by', () => {
    const options = paceOptions('lose', 80, 86, NOW)
    expect(options.map((o) => o.pace)).toEqual(['mild', 'medium', 'aggressive'])
    options.forEach((o) => expect(o.etaIso).toBeTruthy())
    // Faster means sooner, which is the whole point of showing them together.
    const weeks = options.map((o) => o.weeks!)
    expect(weeks[0]).toBeGreaterThan(weeks[1])
    expect(weeks[1]).toBeGreaterThan(weeks[2])
  })

  it('still gives rates when there is no target, just no dates', () => {
    const options = paceOptions('lose', null, 86, NOW)
    expect(options).toHaveLength(3)
    options.forEach((o) => {
      expect(o.rateKgPerWeek).toBeLessThan(0)
      expect(o.etaIso).toBeNull()
    })
  })

  it('offers nothing to maintain, or without a weight to work from', () => {
    expect(paceOptions('maintain', 80, 86, NOW)).toEqual([])
    expect(paceOptions('lose', 80, null, NOW)).toEqual([])
  })

  it('has no date for a target already behind you', () => {
    expect(paceOptions('lose', 90, 86, NOW).every((o) => o.etaIso === null)).toBe(true)
  })
})

describe('paceVerdict', () => {
  it('names a rate with the same words the presets are chosen by', () => {
    // One vocabulary: what you picked and what it is called agree.
    expect(paceVerdict(paceRate('mild', 'lose', 80)!, 80, 'lose')?.band).toBe('mild')
    expect(paceVerdict(paceRate('medium', 'lose', 80)!, 80, 'lose')?.band).toBe('medium')
    expect(paceVerdict(paceRate('aggressive', 'lose', 80)!, 80, 'lose')?.band).toBe('aggressive')
  })

  it('marks anything faster than the fastest preset as beyond it', () => {
    const v = paceVerdict(-1.2, 80, 'lose')
    expect(v?.band).toBe('beyond')
    expect(v?.note).toMatch(/clinician/)
  })

  it('judges the same rate differently going up and going down', () => {
    // 0.25 kg/wk at 80 kg is 0.31%: an ordinary loss, but a fast gain.
    expect(paceVerdict(-0.25, 80, 'lose')?.band).toBe('medium')
    expect(paceVerdict(0.25, 80, 'gain')?.band).toBe('aggressive')
  })

  it('has nothing to say about maintaining or standing still', () => {
    expect(paceVerdict(0, 80, 'lose')).toBeNull()
    expect(paceVerdict(-0.5, 80, 'maintain')).toBeNull()
    expect(paceVerdict(-0.5, 0, 'lose')).toBeNull()
  })
})

describe('recommendedGoal', () => {
  it('suggests the near edge of the healthy band, not its middle', () => {
    // 86 kg at 180 cm is above the band, which tops out at 81. The target sits
    // a hair under that edge rather than on it, so it reads back as healthy.
    const r = recommendedGoal(180, 86)
    expect(r?.direction).toBe('lose')
    expect(r?.targetKg).toBeCloseTo(80.68, 1)
    expect(r!.targetKg).toBeLessThan(81)
  })

  it('suggests coming up to the bottom edge from below it', () => {
    const r = recommendedGoal(180, 55)
    expect(r?.direction).toBe('gain')
    expect(r?.targetKg).toBeCloseTo(60.26, 1)
    expect(r!.targetKg).toBeGreaterThan(59.94)
  })

  it('suggests holding where you are when already inside the band', () => {
    const r = recommendedGoal(180, 70)
    expect(r?.direction).toBe('maintain')
    expect(r?.targetKg).toBe(70)
  })

  it('has nothing to suggest without a height or a weight', () => {
    expect(recommendedGoal(null, 86)).toBeNull()
    expect(recommendedGoal(180, null)).toBeNull()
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

describe('proteinFloor', () => {
  it('anchors on the target rather than the body you are on', () => {
    // 75 kg target at a medium loss: 2.0 g/kg, whatever the scale says today.
    const losing = goal({ direction: 'lose', targetKg: 75, pace: 'medium' })
    expect(proteinFloor(losing, 95)?.grams).toBe(150)
    expect(proteinFloor(losing, 76)?.grams).toBe(150)
    expect(proteinFloor(losing, 95)?.anchorKg).toBe(75)
    expect(proteinFloor(losing, 95)?.anchor).toBe('target')
  })

  it('rises with the pace of a loss, because that is what puts lean mass at risk', () => {
    const at = (pace: PushGoal['pace']) =>
      proteinFloor(goal({ direction: 'lose', targetKg: 75, pace }), 90)!.gPerKg
    expect(at('mild')).toBeLessThan(at('medium'))
    expect(at('medium')).toBeLessThan(at('aggressive'))
    expect(at('aggressive')).toBe(PROTEIN_G_PER_KG.lose.aggressive)
  })

  it('asks the same of every gaining pace, since a surplus protects on its own', () => {
    const grams = PACES.map((pace) => proteinFloor(goal({ direction: 'gain', targetKg: 80, pace }), 75)!.grams)
    expect(new Set(grams).size).toBe(1)
    expect(grams[0]).toBe(Math.round((80 * BASE_PROTEIN_G_PER_KG) / 5) * 5)
  })

  it('takes a maintain goal from the weight it holds', () => {
    const held = proteinFloor(
      { direction: 'maintain', holdKg: 70, toleranceKg: 1, startKg: 70, startedAt: NOW.toISOString() },
      95,
    )
    expect(held?.gPerKg).toBe(BASE_PROTEIN_G_PER_KG)
    expect(held?.anchorKg).toBe(70)
    expect(held?.grams).toBe(110)
  })

  it('falls back to the current body when a goal names no target, and says which', () => {
    const openEnded = proteinFloor(goal({ direction: 'lose', targetKg: null, pace: 'medium' }), 90)
    expect(openEnded?.anchor).toBe('current')
    expect(openEnded?.anchorKg).toBe(90)
    expect(openEnded?.grams).toBe(180)
  })

  it('has nothing to say with neither a target nor a weigh-in', () => {
    expect(proteinFloor(goal({ targetKg: null }), null)).toBeNull()
    expect(proteinFloor(goal({ targetKg: 0 }), null)).toBeNull()
  })

  it('rounds to the nearest five, a floor being no more precise than that', () => {
    // 74.843 kg (165 lb) at 2.2 is 164.65 g.
    expect(proteinFloor(goal({ direction: 'lose', targetKg: 74.843, pace: 'aggressive' }))?.grams).toBe(165)
  })
})

describe('macrosFromGoal', () => {
  const losing = goal({ direction: 'lose', targetKg: 75, pace: 'medium' })

  it('writes the bounds the goal implies, and leaves carbs and fat free', () => {
    const macros = macrosFromGoal(losing, 90, 2600)
    // 0.5% of 90 kg is -0.45 kg/week, about -495 cal a day against 2,600.
    expect(macros.calories.max).toBe(2105)
    expect(macros.calories.min).toBeNull()
    expect(macros.protein.min).toBe(150)
    expect(macros.protein.max).toBeNull()
    expect(macros.carbs).toEqual(NO_GOAL)
    expect(macros.fat).toEqual(NO_GOAL)
  })

  it('replaces what was there rather than reconciling with it', () => {
    // Nothing of the old bounds survives into the generated set.
    const macros = macrosFromGoal(losing, 90, 2600)
    expect(macros).toEqual({
      calories: atMost(2105),
      protein: atLeast(150),
      carbs: NO_GOAL,
      fat: NO_GOAL,
    })
  })

  it('still sets protein when there is no maintenance estimate to build calories on', () => {
    const macros = macrosFromGoal(losing, 90, null)
    expect(macros.calories).toEqual(NO_GOAL)
    expect(macros.protein.min).toBe(150)
  })

  it('asks nothing of energy for a maintain goal, which has no rate to spend', () => {
    const holding = macrosFromGoal(
      { direction: 'maintain', holdKg: 70, toleranceKg: 1, startKg: 70, startedAt: NOW.toISOString() },
      70,
      2400,
    )
    expect(holding.calories.max).toBe(2400)
    expect(holding.protein.min).toBe(110)
  })

  it('leaves every bound empty when there is no weigh-in to work from', () => {
    const macros = macrosFromGoal(goal({ targetKg: null }), null, null)
    expect(macros).toEqual({ calories: NO_GOAL, protein: NO_GOAL, carbs: NO_GOAL, fat: NO_GOAL })
  })
})

describe('rateFromCalories', () => {
  it('undoes dailyEnergyDelta, so a goal and a typed figure meet in the middle', () => {
    const rate = -0.45
    const calories = 2600 + dailyEnergyDelta(rate)
    expect(rateFromCalories(calories, 2600)).toBeCloseTo(rate, 10)
  })

  it('reads a surplus as a gain and a deficit as a loss', () => {
    expect(rateFromCalories(3000, 2833)).toBeGreaterThan(0)
    expect(rateFromCalories(1879, 2833)).toBeLessThan(0)
    expect(rateFromCalories(2833, 2833)).toBe(0)
  })

  it('puts 3,000 cal against a 2,833 maintenance at about a third of a pound a week', () => {
    // 167 cal a day is 1,169 a week, and a pound is 3,500.
    expect(rateFromCalories(3000, 2833) * 2.20462).toBeCloseTo(0.33, 2)
  })
})
