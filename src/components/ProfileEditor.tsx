import { useState } from 'react'
import { useStore } from '../state/useStore'
import { draftFrom, emptyDraft, initialOf, suggestColor } from '../lib/profiles'
import { plural } from '../lib/format'
import { ProfileFields } from './ProfileForm'

/**
 * `first-run` is the screen a browser with nobody in it opens on: there is no
 * app behind it to go back to, so it cannot be cancelled. The other two are
 * reached from the avatar menu and sit inside the app chrome.
 */
export type ProfileEditorVariant = 'first-run' | 'create' | 'edit'

interface Props {
  variant: ProfileEditorVariant
  /** Required for `edit`. */
  profileId?: string
  onClose: () => void
}

const COPY: Record<ProfileEditorVariant, { title: string; sub: string; submit: string }> = {
  'first-run': {
    title: 'Who is this for?',
    sub: 'Everything is kept in this browser — there is no account and no password. Set up a profile to start, and add anyone else sharing this browser later from the circle in the corner.',
    submit: 'Create profile',
  },
  create: {
    title: 'New profile',
    sub: 'Goals, plans and weigh-ins are kept per person. The pantry and meals are shared by everyone, so a food added once is there for all.',
    submit: 'Create profile',
  },
  edit: {
    title: 'Edit profile',
    sub: 'Changing the name or color updates the circle in the corner. Goals, plans and weigh-ins are untouched.',
    submit: 'Save changes',
  },
}

export function ProfileEditor({ variant, profileId, onClose }: Props) {
  const { state, dispatch } = useStore()
  const existing = profileId ? state.profiles.find((p) => p.id === profileId) : undefined
  const [draft, setDraft] = useState(() =>
    existing ? draftFrom(existing, null) : emptyDraft(suggestColor(state.profiles), 'imperial'),
  )
  // Deleting is two steps on the page itself, rather than a dialog that would
  // sit on top of the very thing it is asking about.
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const copy = COPY[variant]
  const named = draft.name.trim().length > 0

  const submit = () => {
    if (!named) return
    if (existing) {
      dispatch({
        type: 'profile/update',
        profile: {
          ...existing,
          name: draft.name.trim(),
          color: draft.color,
          body: draft.body,
          focuses: draft.focuses,
          units: draft.units,
        },
      })
    } else {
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
    onClose()
  }

  const remove = () => {
    if (!existing) return
    dispatch({ type: 'profile/remove', id: existing.id })
    onClose()
  }

  const isLast = state.profiles.length === 1

  return (
    <div className="profile-page">
      <div className="card profile-page-card">
        <div className="profile-page-head">
          <span className={`avatar avatar-lg profile-${draft.color}`} aria-hidden="true">
            {initialOf(draft.name || '?')}
          </span>
          <div>
            <h1>{copy.title}</h1>
            <p className="card-sub">{copy.sub}</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <ProfileFields draft={draft} onChange={setDraft} mode={existing ? 'edit' : 'create'} />

          <div className="inline form-actions">
            <button type="submit" className="btn btn-primary" disabled={!named}>
              {copy.submit}
            </button>
            {variant !== 'first-run' && (
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
            )}
            {!named && <span className="hint">A name is all that is really needed.</span>}
          </div>
        </form>

        {variant === 'edit' && existing && (
          <div className="profile-page-danger">
            {confirmingDelete ? (
              <>
                <p className="hint hint-error">
                  Delete {existing.name}? Their goals, plans and{' '}
                  {plural(existing.weights.length, 'weigh-in')} go too, and it cannot be undone.
                  {isLast && ' This is the only profile, so the app returns to setup.'}
                </p>
                <div className="inline">
                  <button type="button" className="btn btn-danger" onClick={remove}>
                    Yes, delete {existing.name}
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmingDelete(false)}>
                    Keep it
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmingDelete(true)}>
                Delete this profile
              </button>
            )}
          </div>
        )}

        {variant === 'first-run' && (
          <p className="hint profile-page-foot">
            {state.ingredients.length} ingredients and {state.meals.length} meals are already here,
            shared by everyone who uses this browser.
          </p>
        )}
      </div>
    </div>
  )
}
