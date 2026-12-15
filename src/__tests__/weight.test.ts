import { describe, expect, it } from 'vitest'
import type { WeightEntry } from '../types'
import {
  DAY_MS,
  changeOver,
  formatDate,
  formatHeight,
  formatWeight,
  fromDateTimeLocal,
  fromDisplay,
  fromFeetInches,
  latestEntry,
  sortEntries,
  toDateTimeLocal,
  toDisplay,
  toFeetInches,
  perWeightUnit,
  weightUnit,
  withTrend,
} from '../lib/weight'

const BASE = Date.parse('2026-01-01T07:30:00.000Z')

/** `daysAgo` counted back from a fixed instant, so nothing depends on today. */
function entry(daysAgo: number, kg: number, id = `w${daysAgo}`): WeightEntry {
  return { id, kg, at: new Date(BASE - daysAgo * DAY_MS).toISOString() }
}

describe('unit conversion', () => {
  it('converts both ways and round-trips', () => {
    expect(toDisplay(100, 'metric')).toBe(100)
    expect(toDisplay(100, 'imperial')).toBeCloseTo(220.462, 3)
    expect(fromDisplay(220.462, 'imperial')).toBeCloseTo(100, 3)
    expect(fromDisplay(toDisplay(82.5, 'imperial'), 'imperial')).toBeCloseTo(82.5, 6)
  })

  it('names the unit and formats to one decimal', () => {
    expect(weightUnit('imperial')).toBe('lb')
    expect(weightUnit('metric')).toBe('kg')
  })

  it('restates a per-kilogram figure per pound, leaving metric alone', () => {
    expect(perWeightUnit(2.2, 'metric')).toBe(2.2)
    // The protein coefficients, in the units someone imperial would act on.
    expect(perWeightUnit(2.2, 'imperial')).toBeCloseTo(1.0, 2)
    expect(perWeightUnit(1.6, 'imperial')).toBeCloseTo(0.73, 2)
    expect(perWeightUnit(1.8, 'imperial')).toBeCloseTo(0.82, 2)
    expect(formatWeight(82.5, 'metric')).toBe('82.5 kg')
    expect(formatWeight(82.5, 'imperial')).toBe('181.9 lb')
  })
})

describe('sortEntries', () => {
  it('puts the oldest first regardless of input order', () => {
    const sorted = sortEntries([entry(1, 81), entry(10, 83), entry(5, 82)])
    expect(sorted.map((e) => e.kg)).toEqual([83, 82, 81])
  })

  it('does not mutate the input', () => {
    const input = [entry(1, 81), entry(10, 83)]
    sortEntries(input)
    expect(input[0].kg).toBe(81)
  })

  it('keeps two readings taken on the same day', () => {
    const morning: WeightEntry = { id: 'a', kg: 82, at: '2026-01-01T07:00:00.000Z' }
    const evening: WeightEntry = { id: 'b', kg: 83, at: '2026-01-01T19:00:00.000Z' }
    expect(sortEntries([evening, morning]).map((e) => e.id)).toEqual(['a', 'b'])
  })
})

describe('withTrend', () => {
  it('averages by date, not by how many readings happen to be there', () => {
    // Two readings today and one a month ago: the old one must not drag today.
    const points = withTrend([entry(30, 90), entry(0, 80, 'x'), entry(0, 82, 'y')], 7)
    expect(points[points.length - 1].average).toBeCloseTo(81)
  })

  it('leaves a lone reading as its own average', () => {
    const points = withTrend([entry(0, 82)], 7)
    expect(points[0].average).toBe(82)
  })

  it('smooths day-to-day noise', () => {
    const noisy = [entry(4, 80), entry(3, 84), entry(2, 80), entry(1, 84), entry(0, 80)]
    const points = withTrend(noisy, 7)
    // The raw value swings 4 kg; the average sits in the middle.
    expect(points[points.length - 1].kg).toBe(80)
    expect(points[points.length - 1].average).toBeCloseTo(81.6)
  })

  it('drops readings older than the window', () => {
    const points = withTrend([entry(20, 95), entry(1, 80), entry(0, 80)], 7)
    expect(points[points.length - 1].average).toBeCloseTo(80)
  })

  it('includes a reading exactly on the window edge', () => {
    const points = withTrend([entry(7, 90), entry(0, 80)], 7)
    expect(points[points.length - 1].average).toBeCloseTo(85)
  })

  it('returns points in order with their source entry attached', () => {
    const points = withTrend([entry(2, 82), entry(0, 80)], 7)
    expect(points.map((p) => p.entry.id)).toEqual(['w2', 'w0'])
    expect(points[0].time).toBeLessThan(points[1].time)
  })

  it('handles an empty log', () => {
    expect(withTrend([], 7)).toEqual([])
  })
})

describe('changeOver', () => {
  it('compares the trailing averages, not two noisy readings', () => {
    const points = withTrend([entry(30, 85), entry(29, 85), entry(1, 82), entry(0, 82)], 7)
    const change = changeOver(points, 7)
    expect(change).not.toBeNull()
    expect(change!).toBeCloseTo(-3)
  })

  it('reports a gain as positive', () => {
    const points = withTrend([entry(20, 80), entry(0, 84)], 7)
    expect(changeOver(points, 7)!).toBeCloseTo(4)
  })

  it('is null without enough history to look back that far', () => {
    expect(changeOver(withTrend([entry(2, 82), entry(0, 81)], 7), 30)).toBeNull()
    expect(changeOver(withTrend([entry(0, 82)], 7), 7)).toBeNull()
    expect(changeOver([], 7)).toBeNull()
  })

  it('uses the most recent reading at or before the cutoff as the baseline', () => {
    const points = withTrend([entry(40, 95), entry(10, 86), entry(0, 84)], 30)
    // The 10-day-old reading is inside 30 days, so the 40-day one is baseline.
    expect(changeOver(points, 30)).not.toBeNull()
  })
})

describe('latestEntry', () => {
  it('finds the newest reading even when the log is out of order', () => {
    expect(latestEntry([entry(5, 83), entry(0, 81), entry(2, 82)])?.kg).toBe(81)
  })

  it('is null for an empty log', () => {
    expect(latestEntry([])).toBeNull()
  })
})

describe('datetime-local round trip', () => {
  it('reads a local datetime back as the same instant', () => {
    const iso = new Date(BASE).toISOString()
    const roundTripped = fromDateTimeLocal(toDateTimeLocal(iso))
    expect(roundTripped).not.toBeNull()
    // The input has minute precision, so seconds are dropped.
    expect(Math.abs(Date.parse(roundTripped!) - BASE)).toBeLessThan(60_000)
  })

  it('produces a value the input element accepts', () => {
    expect(toDateTimeLocal(new Date(BASE).toISOString())).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  })

  it('rejects an unparseable value rather than storing a bad date', () => {
    expect(fromDateTimeLocal('')).toBeNull()
    expect(fromDateTimeLocal('not a date')).toBeNull()
  })

  it('backdates correctly', () => {
    const stale = fromDateTimeLocal('2025-11-02T08:15')
    expect(stale).not.toBeNull()
    expect(new Date(stale!).getFullYear()).toBe(2025)
  })
})

describe('height in feet and inches', () => {
  it('splits centimeters into feet and inches', () => {
    expect(toFeetInches(175.26)).toEqual({ feet: 5, inches: 9 })
    expect(toFeetInches(180)).toEqual({ feet: 5, inches: 11 })
    expect(toFeetInches(152.4)).toEqual({ feet: 5, inches: 0 })
  })

  it('carries a rounded-up 12th inch into the next foot', () => {
    // 182.6 cm is 71.9 in: it must round to 6'0", never 5'12".
    expect(toFeetInches(182.6)).toEqual({ feet: 6, inches: 0 })
    expect(toFeetInches(0)).toEqual({ feet: 0, inches: 0 })
    expect(toFeetInches(-10)).toEqual({ feet: 0, inches: 0 })
  })

  it('round-trips through centimeters', () => {
    for (const total of [60, 63, 69, 71, 72, 77]) {
      const { feet, inches } = toFeetInches(total * 2.54)
      expect(feet * 12 + inches).toBe(total)
    }
  })

  it('does not clamp the inches, so overflow carries', () => {
    expect(toFeetInches(fromFeetInches(5, 13))).toEqual({ feet: 6, inches: 1 })
    expect(toFeetInches(fromFeetInches(0, 69))).toEqual({ feet: 5, inches: 9 })
    expect(fromFeetInches(-3, 0)).toBe(0)
  })

  it('formats per unit system', () => {
    expect(formatHeight(175.26, 'imperial')).toBe('5\'9"')
    expect(formatHeight(182.6, 'imperial')).toBe("6'0\"")
    expect(formatHeight(180, 'metric')).toBe('180 cm')
  })
})

describe('formatDate', () => {
  it('keeps a calendar date on the day it was written', () => {
    // The bug this guards: `new Date('1992-04-18')` is UTC midnight, which
    // renders as the 17th anywhere behind UTC.
    expect(formatDate('1992-04-18')).toBe('Apr 18, 1992')
    expect(formatDate('2026-01-01')).toBe('Jan 1, 2026')
    expect(formatDate('2026-12-31')).toBe('Dec 31, 2026')
  })

  it('still reads a timestamp in local time', () => {
    const noon = new Date(2026, 4, 9, 12, 0, 0).toISOString()
    expect(formatDate(noon)).toBe('May 9, 2026')
  })
})
