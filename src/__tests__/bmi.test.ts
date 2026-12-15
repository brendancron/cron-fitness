import { describe, expect, it } from 'vitest'
import { bandFor, bmiFrom, BMI_BANDS, scalePosition } from '../lib/bmi'

describe('bmiFrom', () => {
  it('is weight over height in metres squared', () => {
    // 70 kg at 1.75 m is the textbook 22.86.
    expect(bmiFrom(70, 175)).toBeCloseTo(22.86, 2)
    expect(bmiFrom(100, 200)).toBeCloseTo(25, 5)
  })

  it('refuses a height or weight it cannot use', () => {
    expect(bmiFrom(70, 0)).toBeNull()
    expect(bmiFrom(0, 175)).toBeNull()
    expect(bmiFrom(-5, 175)).toBeNull()
  })
})

describe('bandFor', () => {
  it('puts each boundary in the band it opens', () => {
    // The boundaries are the easy thing to get wrong: 18.5 is healthy, not
    // underweight, and 25 is overweight, not healthy.
    expect(bandFor(18.49).id).toBe('underweight')
    expect(bandFor(18.5).id).toBe('healthy')
    expect(bandFor(24.99).id).toBe('healthy')
    expect(bandFor(25).id).toBe('overweight')
    expect(bandFor(29.99).id).toBe('overweight')
    expect(bandFor(30).id).toBe('obese')
  })

  it('covers every value without a gap', () => {
    for (let v = 5; v <= 60; v += 0.25) expect(bandFor(v)).toBeDefined()
    expect(bandFor(0).id).toBe('underweight')
    expect(bandFor(999).id).toBe('obese')
  })

  it('leaves no hole between one band and the next', () => {
    BMI_BANDS.slice(0, -1).forEach((band, i) => {
      expect(band.to).toBe(BMI_BANDS[i + 1].from)
    })
  })
})

describe('scalePosition', () => {
  it('clamps rather than running off the track', () => {
    expect(scalePosition(15)).toBe(0)
    expect(scalePosition(40)).toBe(1)
    expect(scalePosition(5)).toBe(0)
    expect(scalePosition(80)).toBe(1)
    expect(scalePosition(27.5)).toBeCloseTo(0.5, 5)
  })
})
