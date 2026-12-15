import { useState } from 'react'
import { useStore } from '../state/useStore'
import { emptyDraft, initialOf, suggestColor } from '../lib/profiles'
import { ProfileFields } from './ProfileForm'

/**
 * What a browser with nobody in it shows. There is no account system and no
 * way in from elsewhere, so the only thing to do first is say who you are —
 * which makes this the whole page rather than a dialog over a dead app.
 */
export function Onboarding() {
  const { state, dispatch } = useStore()
  const [draft, setDraft] = useState(() => emptyDraft(suggestColor([]), 'imperial'))
  const named = draft.name.trim().length > 0

  const create = () => {
    if (!named) return
    dispatch({
      type: 'profile/add',
      input: {
        name: draft.name,
        color: draft.color,
        body: draft.body,
        focuses: draft.focuses,
        units: draft.units,
      },
      startWeightKg: draft.startWeightKg ?? undefined,
    })
  }

  return (
    <div className="onboarding">
      <div className="card onboarding-card">
        <div className="onboarding-head">
          <span className={`avatar avatar-lg profile-${draft.color}`} aria-hidden="true">
            {initialOf(draft.name || '?')}
          </span>
          <div>
            <h1>Who is this for?</h1>
            <p className="card-sub">
              Everything is kept in this browser — there is no account and no password. Set up a
              profile to start, and add anyone else sharing this browser later from the circle in
              the corner.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            create()
          }}
        >
          <ProfileFields draft={draft} onChange={setDraft} mode="create" />

          <div className="inline modal-actions">
            <button type="submit" className="btn btn-primary" disabled={!named}>
              Create profile
            </button>
            {!named && <span className="hint">A name is all that is really needed.</span>}
          </div>
        </form>

        <p className="hint onboarding-foot">
          {state.ingredients.length} ingredients and {state.meals.length} meals are already here,
          shared by everyone who uses this browser.
        </p>
      </div>
    </div>
  )
}
