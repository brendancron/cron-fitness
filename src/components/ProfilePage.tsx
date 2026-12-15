import { useProfile, useStore } from '../state/useStore'
import { ageFrom, FOCUS_LABELS, initialOf } from '../lib/profiles'
import { formatDate, formatHeight, latestEntry, withTrend } from '../lib/weight'
import { describeGoal, MACRO_KEYS, MACRO_LABELS, MACRO_UNITS } from '../lib/macros'
import { plural } from '../lib/format'
import { SEX_LABELS } from '../lib/tdee'
import { FocusIcon } from './FocusIcon'
import { WeightCard } from './WeightCard'
import { WeightGoalCard } from './WeightGoalCard'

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
export function ProfilePage({ onEdit, onOpenWeight }: { onEdit: () => void; onOpenWeight: () => void }) {
  const profile = useProfile()
  const { state, dispatch } = useStore()

  const age = ageFrom(profile.body.dob)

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
          The card is its own component so the next metric is a card beside
          it, and so this one can be placed anywhere a set of readings exists.
        */}
        <WeightCard
          weights={profile.weights}
          units={profile.units}
          heightCm={profile.body.heightCm}
          onLogWeight={onOpenWeight}
        />

        {/*
          The goal is its own layer, not part of the metric: the readings say
          where you are, the goal says what they are supposed to do, and only
          the goal hands a figure to a plan.
        */}
        <WeightGoalCard
          goal={profile.weightGoal}
          currentKg={latestEntry(profile.weights)?.kg ?? null}
          heightCm={profile.body.heightCm}
          units={profile.units}
          points={withTrend(profile.weights)}
          onSave={(goal) => dispatch({ type: 'weightGoal/set', goal })}
          onClear={() => dispatch({ type: 'weightGoal/clear' })}
        />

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
