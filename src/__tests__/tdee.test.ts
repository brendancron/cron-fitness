import { describe, expect, it } from 'vitest'
import { restingRate, SEX_OFFSET, targetCalories, type Sex, type TdeeInput } from '../lib/tdee'

/** 80 kg, 180 cm, 30 years — the figures the Goals page starts from. */
const BASE: TdeeInput = {
  sex: 'male',
  age: 30,
  weight: 80,
  height: 180,
  activity: 'moderate',
  objective: 'maintain',
}

const withSex = (sex: Sex): TdeeInput => ({ ...BASE, sex })

describe('resting rate', () => {
  it('matches Mifflin-St Jeor for the sexes it was fitted to', () => {
    // 10(80) + 6.25(180) - 5(30) = 1775, then the sex offset.
    expect(restingRate(withSex('male'))).toBe(1780)
    expect(restingRate(withSex('female'))).toBe(1614)
  })

  it('puts an unspecified sex exactly midway between the two', () => {
    const male = restingRate(withSex('male'))
    const female = restingRate(withSex('female'))
    expect(restingRate(withSex('unspecified'))).toBe((male + female) / 2)
    expect(SEX_OFFSET.unspecified).toBe((SEX_OFFSET.male + SEX_OFFSET.female) / 2)
  })

  it('keeps the unspecified estimate between the other two', () => {
    const [female, unspecified, male] = (['female', 'unspecified', 'male'] as Sex[]).map((sex) =>
      targetCalories(withSex(sex)),
    )
    expect(female).toBeLessThan(unspecified)
    expect(unspecified).toBeLessThan(male)
  })

  it('falls with age and rises with size', () => {
    expect(restingRate({ ...BASE, age: 40 })).toBeLessThan(restingRate(BASE))
    expect(restingRate({ ...BASE, weight: 90 })).toBeGreaterThan(restingRate(BASE))
    expect(restingRate({ ...BASE, height: 190 })).toBeGreaterThan(restingRate(BASE))
  })
})
