import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { StoreProvider } from '../state/store'
import { GoalsPage } from '../pages/GoalsPage'
import { IngredientsPage } from '../pages/IngredientsPage'
import { MealsPage } from '../pages/MealsPage'
import { PlanPage } from '../pages/PlanPage'
import { WeightPage } from '../pages/WeightPage'
import App from '../App'
import { ProfilePage } from '../components/ProfilePage'
import { WeightCard } from '../components/WeightCard'
import { WeightGoalCard } from '../components/WeightGoalCard'
import { withTrend } from '../lib/weight'
import { buildDemoState, demoWeights } from './fixtures'

const KEY = 'macro-planner:v1'

/** Minimal localStorage so the store and theme toggle behave as in a browser. */
beforeAll(() => {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    },
  })
})

/**
 * A browser starts with nobody, which would send every page to the setup
 * screen. These tests are about the pages themselves, so give them a profile.
 */
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(KEY, JSON.stringify(buildDemoState()))
})

function render(node: React.ReactElement): string {
  return renderToString(<StoreProvider>{node}</StoreProvider>)
}

describe('pages render without throwing', () => {
  it('renders the whole app shell', () => {
    const html = renderToString(<App />)
    expect(html).toContain('Macro Planner')
  })

  it('renders the profile overview with what is known about the person', () => {
    const html = render(<ProfilePage onEdit={() => {}} onOpenWeight={() => {}} />)
    // The name is the heading for the body facts, so there is no separate
    // "About you" above them — the labels are what proves they rendered.
    expect(html).not.toContain('About you')
    expect(html).toContain('Date of birth')
    expect(html).toContain('Height')
    expect(html).toContain('What you are here to do')
    // Weight is the first tracked metric, and the demo profile has history,
    // so the card shows a chart rather than its empty state.
    expect(html).toContain('Weight')
    expect(html).toContain('30-day change')
    expect(html).toContain('<svg')
    expect(html).not.toContain('The chart starts with your first weigh-in')
    expect(html).toContain('Goals and plans')
    // The demo profile has no height, so BMI cannot be computed and the card
    // asks for the missing number instead of guessing one.
    expect(html).toContain('Body mass index')
    expect(html).toContain('Add your height')
    // The demo profile logs weigh-ins but has no body details filled in.
    expect(html).toContain('Not set')
  })

  it('shows BMI with its limits attached once height and weight are known', () => {
    const state = buildDemoState()
    state.profiles[0].body = { ...state.profiles[0].body, heightCm: 180 }
    localStorage.setItem(KEY, JSON.stringify(state))

    const html = render(<ProfilePage onEdit={() => {}} onOpenWeight={() => {}} />)
    expect(html).toContain('Body mass index')
    expect(html).not.toContain('Add your height')
    // The band is named in text, so the reading never rests on color alone.
    expect(html).toMatch(/Underweight|Healthy weight|Overweight|Obese/)
    // The caveat is part of the card, not something a caller may omit.
    expect(html).toContain('not a measure of health')
    expect(html).toContain('cannot tell muscle from fat')
  })

  it('renders the weight card from readings alone, with no store behind it', () => {
    // Rendered outside StoreProvider on purpose: the card takes its data as
    // props, so it can go anywhere a set of weigh-ins exists rather than only
    // where the active profile is.
    const html = renderToString(
      <WeightCard weights={demoWeights()} units="imperial" heightCm={180} />,
    )
    expect(html).toContain('Weight')
    expect(html).toContain('Body mass index')
    // The caveat is revealed on hover, not removed: it stays in the markup and
    // stays wired to its trigger, so a screen reader reaches it either way.
    expect(html).toContain('not a measure of health')
    expect(html).toContain('role="tooltip"')
    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1]
    expect(describedBy).toBeTruthy()
    expect(html).toContain(`id="${describedBy}"`)
    // No handler given, so the card offers no button to a read-only placement.
    expect(html).not.toContain('Log a weigh-in')
  })

  it('offers to set a weight goal when there is none', () => {
    const html = renderToString(
      <WeightGoalCard
        goal={null}
        currentKg={86}
        heightCm={180}
        units="metric"
        points={withTrend(demoWeights())}
        maintenanceCalories={2400}
        onSave={() => {}}
        onClear={() => {}}
      />,
    )
    expect(html).toContain('Weight goal')
    // The kind comes first, described by what each is made of, because losing
    // and maintaining do not ask for the same things.
    expect(html).toContain('Lose weight')
    expect(html).toContain('Maintain weight')
    expect(html).toContain('Gain weight')
    expect(html).toContain('A band to stay inside')
  })

  it('will not turn a destination into a calorie figure with no weigh-in', () => {
    // The centre of the layer: a pace is a share of bodyweight, so with no
    // reading there is no rate, and the card says so instead of inventing one.
    const html = renderToString(
      <WeightGoalCard
        goal={{
          direction: 'lose',
          targetKg: 80,
          pace: 'medium',
          startKg: 86,
          startedAt: '2026-12-01T00:00:00.000Z',
        }}
        currentKg={null}
        heightCm={180}
        units="metric"
        points={[]}
        maintenanceCalories={2400}
        onSave={() => {}}
        onClear={() => {}}
      />
    )
    expect(html).toContain('a weigh-in is needed')
    expect(html).not.toContain('asks of a plan')
  })

  it('reports a maintain goal as a band it is in or out of', () => {
    const hold = {
      direction: 'maintain' as const,
      holdKg: 80,
      toleranceKg: 1,
      startKg: 80,
      startedAt: '2026-12-01T00:00:00.000Z',
    }
    const inside = renderToString(
      <WeightGoalCard
        goal={hold}
        currentKg={80.5}
        heightCm={180}
        units="metric"
        points={withTrend(demoWeights())}
        maintenanceCalories={2400}
        onSave={() => {}}
        onClear={() => {}}
      />
    )
    expect(inside).toContain('Inside the band')
    // A band has nowhere to arrive, so it asks nothing of a calorie plan.
    expect(inside).not.toContain('asks of a plan')

    const out = renderToString(
      <WeightGoalCard
        goal={hold}
        currentKg={82}
        heightCm={180}
        units="metric"
        points={withTrend(demoWeights())}
        maintenanceCalories={2400}
        onSave={() => {}}
        onClear={() => {}}
      />
    )
    expect(out).toContain('above the band')
  })

  it('shows what a paced goal asks of a plan', () => {
    const html = renderToString(
      <WeightGoalCard
        goal={{
          direction: 'lose',
          targetKg: 80,
          pace: 'medium',
          startKg: 86,
          startedAt: '2026-12-01T00:00:00.000Z',
        }}
        currentKg={86}
        heightCm={180}
        units="metric"
        points={withTrend(demoWeights())}
        maintenanceCalories={2400}
        onSave={() => {}}
        onClear={() => {}}
      />,
    )
    expect(html).toContain('asks of a plan')
    // Medium loss at 86 kg is 0.43 a week: 473 under a maintenance of 2,400.
    expect(html).toContain('473')
    expect(html).toContain('1,927')
    expect(html).toContain('Intended against observed')
  })

  it('will not state a daily intake without the body details behind it', () => {
    // Maintenance is an estimate from age, height and weight. With any of them
    // missing the card shows the budget alone rather than a precise-looking
    // number resting on a default age.
    const html = renderToString(
      <WeightGoalCard
        goal={{
          direction: 'lose',
          targetKg: 80,
          pace: 'medium',
          startKg: 86,
          startedAt: '2026-12-01T00:00:00.000Z',
        }}
        currentKg={86}
        heightCm={180}
        units="metric"
        points={withTrend(demoWeights())}
        maintenanceCalories={null}
        onSave={() => {}}
        onClear={() => {}}
      />
    )
    expect(html).toContain('-473')
    expect(html).toContain('against maintenance')
    // No absolute intake, because there is no honest maintenance to add it to.
    expect(html).not.toContain('1,927')
  })

  it('opens on profile setup when nobody exists yet', () => {
    localStorage.clear()
    const html = renderToString(<App />)
    expect(html).toContain('Who is this for?')
    expect(html).toContain('Create profile')
    // The shell is not behind it: there is nothing to show without a profile.
    expect(html).not.toContain('Goals first, food second')
  })

  it('holds the macros back until there is a weight goal to derive them from', () => {
    // The order is the feature: macros are what a weight goal is for, so the
    // page does not offer a calorie ceiling to type before there is a goal
    // that implies one.
    const html = render(<GoalsPage />)
    expect(html).toContain('Macro goals')
    expect(html).toContain('Weight goal')
    expect(html).toContain('Your macros come next')
    expect(html).not.toContain('Daily bounds')
    expect(html).not.toContain('Starting points')
  })

  it('renders the goals page with the current targets once a goal is set', () => {
    const state = buildDemoState()
    // Maintenance is only stated when the body behind it is real, so the join
    // between goal and calories needs a body to appear at all.
    state.profiles[0].body = { sex: 'male', dob: '1992-04-18', heightCm: 180, activity: 'moderate' }
    state.profiles[0].weightGoal = {
      direction: 'lose',
      targetKg: 80,
      pace: 'medium',
      startKg: 86,
      startedAt: '2026-12-01T00:00:00.000Z',
    }
    localStorage.setItem(KEY, JSON.stringify(state))

    const html = render(<GoalsPage />)
    expect(html).toContain('Your macro breakdown')
    // The tiles are the editor now; there is no separate bounds table.
    expect(html).not.toContain('Daily bounds')
    // The figures are editable inputs now, not read-only tile captions.
    expect(html).toContain('value="2400"')
    expect(html).toContain('value="180"')
    expect(html).toContain('Maximum Calories in cal')
    expect(html).toContain('Minimum Protein in g')
    // The page is the goal and the bounds it generates, nothing beside them.
    expect(html).not.toContain('Starting points')
    expect(html).not.toContain('Energy from your bounds')
    // Protein density is stated in the profile's own unit of weight.
    expect(html).toContain('g per lb of your')
    expect(html).not.toContain('g per kg')
    // The bounds are generated by the goal, so the page states where they came
    // from and offers a way back to them rather than negotiating with them.
    expect(html).toContain('Generated from the weight goal above')
    expect(html).toContain('Rebuild from my weight goal')
    // No second, competing prescription, and no figure asking to be reconciled.
    expect(html).not.toContain('Work out a target')
    expect(html).not.toContain('Objective')
    expect(html).not.toContain('What your goal asks for')
    expect(html).not.toContain('Use the goal')
    // A hand-set calorie bound answers for itself, in weight on the scale.
    expect(html).toContain('a day you would')
    expect(html).toContain('a week')
    // Each generated figure accounts for itself on its own tile. The seeded
    // bounds differ from what this goal asks, so both notes name the gap.
    expect(html).toContain('on a maintenance of')
    expect(html).toContain('Your goal asks')
  })

  it('renders the ingredients page with the starter pantry', () => {
    const html = render(<IngredientsPage />)
    expect(html).toContain('Chicken breast, raw')
    expect(html).toContain('Add ingredient')
  })

  it('renders the meals page with a meal selected', () => {
    const html = render(<MealsPage />)
    expect(html).toContain('Protein oats')
    expect(html).toContain('Build the meal')
  })

  it('renders the per-meal target beside the meal being built', () => {
    const html = render(<MealsPage />)
    expect(html).toContain('Against one meal')
    // The counts offered, with the one the protein floor recommends flagged.
    expect(html).toContain('3 meals')
    expect(html).toContain('5 meals')
    expect(html).toContain('suggested')
    // The reasoning, not just the figure: the band it was measured against.
    expect(html).toContain('g/kg a meal')
    // The demo profile has weigh-ins, so the dose is scaled rather than generic.
    expect(html).not.toContain('No weigh-in yet')
  })

  it('renders the plan page with totals, meters and the fit panel', () => {
    const html = render(<PlanPage />)
    expect(html).toContain('Training day')
    expect(html).toContain('Against your bounds')
    expect(html).toContain('What fits what')
    // Two meters: the default bounds cover calories and protein only, so carbs
    // and fat have no scale to measure against and render as plain readouts.
    expect(html.match(/role="meter"/g)).toHaveLength(2)
    expect(html.match(/Tracked, no target set/g)).toHaveLength(2)
    // aria-valuenow must never sit outside the declared range, even when over goal.
    for (const meter of html.match(/role="meter"[^>]*/g) ?? []) {
      const now = Number(/aria-valuenow="(\d+)"/.exec(meter)?.[1])
      const max = Number(/aria-valuemax="(\d+)"/.exec(meter)?.[1])
      expect(now).toBeLessThanOrEqual(max)
    }
  })

  it('renders the weight tracker with a chart and the readings table', () => {
    const html = render(<WeightPage />)
    expect(html).toContain('Log a weigh-in')
    expect(html).toContain('Every reading')
    // The chart is one labelled figure with a table beside it.
    expect(html).toContain('<svg')
    expect(html).toContain('Weight over time:')
    expect(html).toContain('7-day average')
    // US units by default.
    expect(html).toContain('lb')
  })

  it('offers the backdating control without forcing it on', () => {
    const html = render(<WeightPage />)
    expect(html).toContain('Set the date and time myself')
    expect(html).toContain('Otherwise it is logged as now.')
    // The datetime input only appears once the override is turned on.
    expect(html).not.toContain('type="datetime-local"')
  })

  it('gives every macro meter an accessible name stating its bound', () => {
    const html = render(<PlanPage />)
    for (const macro of ['Calories', 'Protein']) {
      expect(html).toContain(`aria-label="${macro}:`)
    }
    expect(html).toContain('at most 2,400 cal"')
    expect(html).toContain('at least 180 g"')
  })
})
