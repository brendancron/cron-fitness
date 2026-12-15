import { useState } from 'react'
import { StoreProvider } from './state/store'
import { GoalsPage } from './pages/GoalsPage'
import { IngredientsPage } from './pages/IngredientsPage'
import { MealsPage } from './pages/MealsPage'
import { PlanPage } from './pages/PlanPage'
import { WeightPage } from './pages/WeightPage'
import { DataMenu } from './components/DataMenu'
import { ThemeToggle } from './components/ThemeToggle'
import { ProfileMenu } from './components/ProfileMenu'
import { ProfilePage } from './components/ProfilePage'
import { ProfileEditor } from './components/ProfileEditor'
import { useProfile, useStore } from './state/useStore'

const TABS = [
  { id: 'goals', label: 'Goals', render: () => <GoalsPage /> },
  { id: 'ingredients', label: 'Ingredients', render: () => <IngredientsPage /> },
  { id: 'meals', label: 'Meals', render: () => <MealsPage /> },
  { id: 'plan', label: 'Plan', render: () => <PlanPage /> },
  { id: 'weight', label: 'Weight', render: () => <WeightPage /> },
] as const

type TabId = (typeof TABS)[number]['id']

/**
 * What the main area is showing. The editor remembers where it was opened
 * from, so cancelling puts you back rather than somewhere arbitrary.
 */
type View =
  | { kind: 'tab'; id: TabId }
  | { kind: 'profile' }
  | { kind: 'editor'; variant: 'create' | 'edit'; profileId?: string; back: View }

const PLAN: View = { kind: 'tab', id: 'plan' }
const PROFILE: View = { kind: 'profile' }

export default function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  )
}

function Root() {
  const { profile } = useStore()
  const [view, setView] = useState<View>(PLAN)

  // Nobody created yet: setup is the whole page, and cannot be cancelled.
  // Finishing it lands on the new profile rather than dropping you into a
  // planner you have not told anything about yourself yet.
  if (!profile) {
    return <ProfileEditor variant="first-run" onClose={() => setView(PROFILE)} />
  }
  return <Shell view={view} setView={setView} />
}

function Shell({ view, setView }: { view: View; setView: (view: View) => void }) {
  const profile = useProfile()
  const tabId = view.kind === 'tab' ? view.id : null
  const active = TABS.find((t) => t.id === tabId) ?? TABS[0]

  const openEditor = (variant: 'create' | 'edit', profileId?: string) =>
    setView({ kind: 'editor', variant, profileId, back: view })

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>Macro Planner</strong>
          <span>Goals first, food second</span>
        </div>

        <nav className="nav" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setView({ kind: 'tab', id: t.id })}
              aria-current={t.id === tabId ? 'page' : undefined}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <ThemeToggle />
        <DataMenu />
        <ProfileMenu
          onViewProfile={() => setView(PROFILE)}
          onCreate={() => openEditor('create')}
          onEdit={(id) => openEditor('edit', id)}
        />
      </header>

      {/*
        Keyed by profile: switching people throws away page-local state, so a
        half-typed weigh-in or a what-if calorie figure never carries across.
      */}
      <main className="main" key={view.kind === 'tab' ? profile.id : view.kind}>
        {view.kind === 'editor' ? (
          <ProfileEditor
            variant={view.variant}
            profileId={view.profileId}
            onClose={() => setView(view.variant === 'create' ? PROFILE : view.back)}
          />
        ) : view.kind === 'profile' ? (
          <ProfilePage
            onEdit={() => openEditor('edit', profile.id)}
            onOpenWeight={() => setView({ kind: 'tab', id: 'weight' })}
          />
        ) : (
          active.render()
        )}
      </main>
    </div>
  )
}
