import { useProfile, useStore } from '../state/useStore'
import { ageFrom, FOCUS_LABELS, initialOf } from '../lib/profiles'
import {
  changeOver,
  DAY_MS,
  formatDate,
  formatHeight,
  formatWeight,
  latestEntry,
  toDisplay,
  TREND_WINDOW,
  weightUnit,
  withTrend,
} from '../lib/weight'
import { describeGoal, MACRO_KEYS, MACRO_LABELS, MACRO_UNITS } from '../lib/macros'
import { plural, signed } from '../lib/format'
import { SEX_LABELS } from '../lib/tdee'
import { bmiFrom } from '../lib/bmi'
import { FocusIcon } from './FocusIcon'
import { WeightChart } from './WeightChart'
import { BmiGauge } from './BmiGauge'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="profile-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const UNSET = <span className="hint">Not set</span>

/**
 * The profile shows a recent window rather than everything: it is a glance at
 * where you are heading, and the Weight tab is where the whole history and the
 * other ranges live.
 */
const CHART_DAYS = 90

/**
 * Where a profile lives once it exists: what has been said about this person,
 * and where their numbers currently stand. Read-only — everything here is
 * changed on the screen that owns it.
 */
export function ProfilePage({ onEdit, onOpenWeight }: { onEdit: () => void; onOpenWeight: () => void }) {
  const profile = useProfile()
  const { state } = useStore()

  const age = ageFrom(profile.body.dob)
  const latest = latestEntry(profile.weights)
  const trend = withTrend(profile.weights)
  // Trend is a difference, so it is converted and signed rather than formatted
  // as a mass: "-1.4 lb" reads as movement, "1.4 lb" would read as a weight.
  const change = changeOver(trend, 30)
  const changeShown =
    change === null ? null : `${signed(toDisplay(change, profile.units), 1)} ${weightUnit(profile.units)}`
  // The window is measured back from the latest reading, not from today: if
  // nobody has weighed in for six months, their last 90 days of history is
  // worth more than an empty frame. It also keeps this render pure.
  const newest = trend[trend.length - 1]?.time ?? 0
  const recent = trend.filter((p) => p.time >= newest - CHART_DAYS * DAY_MS)
  // One point draws nothing useful, so fall back to the whole history.
  const chartPoints = recent.length > 1 ? recent : trend
  // Needs both numbers; either one missing means there is nothing to show.
  const bmi = latest && profile.body.heightCm ? bmiFrom(latest.kg, profile.body.heightCm) : null

  return (
    <div className="profile-page">
      <div className="profile-page-card profile-page-wide">
        {/*
          Name and body are one card: the heading is the person, so a second
          "About you" below it was labelling what the name already said.
        */}
        <div className="card">
          <div className="profile-page-head">
            <span className={`avatar avatar-lg profile-${profile.color}`} aria-hidden="true">
              {initialOf(profile.name)}
            </span>
            <div>
              <h1>{profile.name}</h1>
              <p className="card-sub">
                One of {plural(state.profiles.length, 'profile')} in this browser. Goals, plans and
                weigh-ins below are yours alone; the pantry and meals are shared.
              </p>
            </div>
            <button type="button" className="btn" onClick={onEdit}>
              Edit profile
            </button>
          </div>

          <dl className="profile-facts profile-facts-joined">
            <Row label="Sex">{SEX_LABELS[profile.body.sex]}</Row>
            <Row label="Date of birth">
              {profile.body.dob ? `${formatDate(profile.body.dob)} · ${age} years old` : UNSET}
            </Row>
            <Row label="Height">
              {profile.body.heightCm ? formatHeight(profile.body.heightCm, profile.units) : UNSET}
            </Row>
            <Row label="Units">{profile.units === 'imperial' ? 'lb / ft in' : 'kg / cm'}</Row>
          </dl>
        </div>

        <div className="card">
          <h2>What you are here to do</h2>
          {profile.focuses.length === 0 ? (
            <p className="card-sub">
              Nothing picked yet. These do not change how the app behaves — they are a note of what
              you are working towards, and what the tools here will be built around.
            </p>
          ) : (
            <div className="focus-grid">
              {profile.focuses.map((focus) => (
                <span key={focus} className="focus-chip is-picked" aria-hidden="false">
                  <FocusIcon focus={focus} />
                  <span>{FOCUS_LABELS[focus]}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/*
          Weight is the first metric tracked here, and for now the only one.
          It gets a card of its own rather than a line in a summary, so that
          adding the next metric is adding a card beside it.
        */}
        <div className="card">
          <div className="card-head">
            <h2>Weight</h2>
            <button type="button" className="btn btn-sm" onClick={onOpenWeight}>
              {profile.weights.length === 0 ? 'Log your first weigh-in' : 'Log a weigh-in'}
            </button>
          </div>

          {profile.weights.length === 0 ? (
            <p className="empty">
              Nothing logged yet. The chart starts with your first weigh-in.
            </p>
          ) : (
            <>
              <dl className="profile-facts">
                <Row label="Latest">
                  {latest ? `${formatWeight(latest.kg, profile.units)}` : UNSET}
                </Row>
                <Row label="As of">{latest ? formatDate(latest.at) : UNSET}</Row>
                <Row label="30-day change">
                  {changeShown ?? <span className="hint">Not enough history yet</span>}
                </Row>
                <Row label="Readings logged">{plural(profile.weights.length, 'weigh-in')}</Row>
              </dl>

              <div className="profile-chart">
                <WeightChart
                  points={chartPoints}
                  units={profile.units}
                  windowDays={TREND_WINDOW}
                />
              </div>
              <p className="hint profile-chart-note">
                Dots are weigh-ins, the line the {TREND_WINDOW}-day average, over the{' '}
                {CHART_DAYS} days up to your latest reading. The Weight tab has the full history
                and other ranges.
              </p>
            </>
          )}
        </div>

        <div className="card">
          <h2>Body mass index</h2>
          {bmi === null ? (
            <p className="empty">
              {profile.body.heightCm
                ? 'Log a weigh-in to see where your BMI falls.'
                : 'Add your height to see where your BMI falls.'}
            </p>
          ) : (
            <>
              <BmiGauge bmi={bmi} />
              <p className="hint bmi-note">
                BMI is a rough screening figure, not a measure of health. It knows only your
                height and your weight, so it cannot tell muscle from fat and takes no account
                of build, age, sex or ancestry — muscular people routinely read high while
                carrying very little fat. Treat it as one crude guideline among many rather
                than a verdict, and talk to a clinician before acting on it.
              </p>
            </>
          )}
        </div>

        <div className="card">
          <h2>Goals and plans</h2>
          <dl className="profile-facts">
            {MACRO_KEYS.map((macro) => (
              <Row key={macro} label={MACRO_LABELS[macro]}>
                {describeGoal(profile.goals[macro], MACRO_UNITS[macro])}
              </Row>
            ))}
            <Row label="Meal plans">{plural(profile.plans.length, 'plan')}</Row>
          </dl>
        </div>
      </div>
    </div>
  )
}
