import type { ReactNode } from 'react'
import type { UnitSystem, WeightEntry } from '../types'
import {
  changeOver,
  DAY_MS,
  formatDate,
  formatWeight,
  latestEntry,
  signedWeight,
  TREND_WINDOW,
  withTrend,
} from '../lib/weight'
import { plural } from '../lib/format'
import { bmiFrom } from '../lib/bmi'
import { WeightChart } from './WeightChart'
import { BmiGauge } from './BmiGauge'

/**
 * The window drawn on a summary card. Measured back from the latest reading
 * rather than from today: someone who stopped logging six months ago is better
 * served by their last 90 days than by an empty frame, and it keeps the render
 * pure.
 */
const CHART_DAYS = 90

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="profile-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

interface Props {
  weights: WeightEntry[]
  units: UnitSystem
  /** Needed for BMI; without it that section asks for a height. */
  heightCm: number | null
  /** Omit to drop the button, for a read-only placement. */
  onLogWeight?: () => void
  /** Days of history drawn. */
  chartDays?: number
}

/**
 * Weight as a whole: the headline figures, the trend, and the BMI that falls
 * out of the latest reading and a height.
 *
 * It takes the readings rather than a profile so it can be dropped anywhere a
 * set of weigh-ins exists — a comparison, a past self, someone else's card —
 * without being tied to whoever is currently active.
 */
export function WeightCard({ weights, units, heightCm, onLogWeight, chartDays = CHART_DAYS }: Props) {
  const latest = latestEntry(weights)
  const trend = withTrend(weights)
  const change = changeOver(trend, 30)
  const newest = trend[trend.length - 1]?.time ?? 0
  const recent = trend.filter((p) => p.time >= newest - chartDays * DAY_MS)
  // One point draws nothing useful, so fall back to the whole history.
  const chartPoints = recent.length > 1 ? recent : trend
  const bmi = latest && heightCm ? bmiFrom(latest.kg, heightCm) : null

  return (
    <div className="card">
      <div className="card-head">
        <h2>Weight</h2>
        {onLogWeight && (
          <button type="button" className="btn btn-sm" onClick={onLogWeight}>
            {weights.length === 0 ? 'Log your first weigh-in' : 'Log a weigh-in'}
          </button>
        )}
      </div>

      {weights.length === 0 ? (
        <p className="empty">Nothing logged yet. The chart starts with your first weigh-in.</p>
      ) : (
        <>
          <dl className="profile-facts">
            <Fact label="Latest">{latest ? formatWeight(latest.kg, units) : null}</Fact>
            <Fact label="As of">{latest ? formatDate(latest.at) : null}</Fact>
            <Fact label="30-day change">
              {change === null ? (
                <span className="hint">Not enough history yet</span>
              ) : (
                signedWeight(change, units)
              )}
            </Fact>
            <Fact label="Readings logged">{plural(weights.length, 'weigh-in')}</Fact>
          </dl>

          <div className="profile-chart">
            <WeightChart points={chartPoints} units={units} windowDays={TREND_WINDOW} />
          </div>
          <p className="hint profile-chart-note">
            Dots are weigh-ins, the line the {TREND_WINDOW}-day average, over the {chartDays} days
            up to your latest reading. The Weight tab has the full history and other ranges.
          </p>

          {/* BMI belongs with weight: it is that reading plus a height. */}
          <div className="card-section">
            {bmi === null ? (
              // The gauge carries its own title, so name it here when absent.
              <>
                <h3>Body mass index</h3>
                <p className="empty">Add your height to see where your BMI falls.</p>
              </>
            ) : (
              <BmiGauge bmi={bmi} />
            )}
          </div>
        </>
      )}
    </div>
  )
}
