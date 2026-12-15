import { useProfile, useStore } from '../state/useStore'
import { ageFrom, FOCUS_LABELS, initialOf } from '../lib/profiles'
import {
  changeOver,
  formatDate,
  formatHeight,
  formatWeight,
  latestEntry,
  toDisplay,
  weightUnit,
  withTrend,
} from '../lib/weight'
import { describeGoal, MACRO_KEYS, MACRO_LABELS, MACRO_UNITS } from '../lib/macros'
import { plural, signed } from '../lib/format'
import { SEX_LABELS } from '../lib/tdee'
import { FocusIcon } from './FocusIcon'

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
 * Where a profile lives once it exists: what has been said about this person,
 * and where their numbers currently stand. Read-only — everything here is
 * changed on the screen that owns it.
 */
export function ProfilePage({ onEdit }: { onEdit: () => void }) {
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

  return (
    <div className="profile-page">
      <div className="profile-page-card">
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

        <div className="card">
          <h2>Where you are</h2>
          <dl className="profile-facts">
            <Row label="Latest weigh-in">
              {latest ? (
                `${formatWeight(latest.kg, profile.units)} · ${formatDate(latest.at)}`
              ) : (
                UNSET
              )}
            </Row>
            <Row label="Readings logged">{plural(profile.weights.length, 'weigh-in')}</Row>
            <Row label="30-day trend">
              {changeShown ?? <span className="hint">Not enough history yet</span>}
            </Row>
            <Row label="Meal plans">{plural(profile.plans.length, 'plan')}</Row>
          </dl>
        </div>

        <div className="card">
          <h2>Your bounds</h2>
          <dl className="profile-facts">
            {MACRO_KEYS.map((macro) => (
              <Row key={macro} label={MACRO_LABELS[macro]}>
                {describeGoal(profile.goals[macro], MACRO_UNITS[macro])}
              </Row>
            ))}
          </dl>
        </div>
      </div>
    </div>
  )
}
