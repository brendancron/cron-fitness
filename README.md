# Macro Planner

A meal planner that works backwards from your macros. Set daily **bounds** —
a ceiling on what you want to stay under, a floor on what you want to clear, or
no target at all — then build ingredients into meals and meals into a day, and
read the plan against those bounds at every step.

React 19 + TypeScript + Vite. No backend — everything is held in `localStorage`
in your own browser, with JSON export and import so the data is never trapped.

Live at **<https://brendancron.github.io/macro-planner/>** — your data stays in
that browser, so the hosted copy and a local checkout keep separate plans.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
```

Pushing to `main` typechecks, lints, tests and publishes to GitHub Pages
(`.github/workflows/deploy.yml`). The build is served from `/macro-planner/`,
which is why `vite.config.ts` sets `base` for builds but leaves the dev server
at `/`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Watch mode |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | oxlint |

## How it fits together

Five screens — four for food, one for bodyweight:

1. **Goals** — a bound per macro rather than a figure to hit. Each one is set to
   *at most* (a ceiling), *at least* (a floor), *between* (both), or *no target*
   — counted and displayed everywhere, but never judged and never chased.

   **The app holds no opinion about which macros you care about.** The default
   bounds energy and protein only — calories at most 2,400, protein at least
   180 g, carbs and fat free to move day to day — because keeping those two
   steady while letting the other two fall where they like is a common way to
   run this. It is only a default. The **Starting points** card switches the
   whole shape in one click:

   | Starting point | Bounds |
   | --- | --- |
   | Calories and protein only | calorie ceiling, protein floor |
   | Calories, protein and a fat floor | the above, plus a minimum fat intake |
   | Full split, balanced | all four, from a 30 / 40 / 30 share of energy |
   | Full split, lower carb | all four, from a 35 / 25 / 40 share |
   | Track only | nothing bounded; everything still counted |

   Switching keeps the calorie and protein figures you already had. Any row can
   then be adjusted by hand, and the card stops claiming a match once your bounds
   are genuinely your own.

   The Mifflin-St Jeor estimate works the same way: **it rewrites the figures
   inside the bounds you already have and adds none**, so applying it never
   quietly introduces a target for a macro you left free.

   Mifflin-St Jeor was only ever fitted to male and female, which are a flat
   offset apart in the equation. **Prefer not to say** takes the midpoint of the
   two rather than guessing — about 83 cal from either, and marked as the
   compromise it is instead of being passed off as a derived figure.
2. **Ingredients** — the pantry. Each one stores macros for a single reference
   serving (4 oz of chicken, 1 cup of rice, 1 tbsp of oil, 1 scoop of whey, 1
   `unit` for anything that comes as a packet or bar), so amounts scale linearly
   from whatever is on the label. Searchable by name or brand; 31 common foods
   ship as a starting point, in US customary servings. Macronutrient *amounts* stay in
   grams, because that is what every nutrition label prints.
3. **Meals** — ingredients plus amounts. Totals, energy split and the share of
   your daily goal update as you change any quantity.
4. **Plan** — meals dropped into breakfast / lunch / dinner / snack, each with a
   servings multiplier. Each meter reads in its own bound's terms: *room left*
   under a ceiling, *to go* under a floor, a marked floor inside a range, and a
   plain readout for anything untargeted. Anything past a ceiling is drawn in the
   over color and labeled.

### Weight

The **Weight** screen logs a weigh-in, optionally backdated. Leave the date alone
and it records the moment you submit; tick **Set the date and time myself** and
you get a datetime field for filling in readings you took earlier. Entries can be
edited or deleted, and every reading is listed beneath the chart.

The chart shows each weigh-in as a dot and a **7-day trailing average** as the
solid line, because day-to-day bodyweight is mostly water and a raw line alone
misleads. The average is trailing *by date*, not by entry count, so a week's gap
does not drag a stale reading into today's figure, and two weigh-ins on one day
both count. Hovering gives a crosshair and both figures for that day. The stat
tiles compare trailing averages rather than two noisy mornings, so "down 3.1 lb
over 30 days" means the trend moved, not that you caught a good morning.

Mass is stored in kilograms and converted for display, so switching between lb
and kg never changes what you logged. That preference is shared with the energy
estimate on the Goals screen, which can also pull in your latest weigh-in.

### Working in reverse

The **"What fits what's left"** panel on the Plan screen is the point of the
app, and the two kinds of bound play different roles in it:

- **Floors are the work.** What the plan still has to reach is the shortfall
  against each floor. Nothing else is chased — a ceiling is not a quota, and an
  untargeted macro is never filled.
- **Ceilings are the constraint.** Every suggested portion is trimmed to fit the
  room left under each ceiling, including calories. When a ceiling is what set
  the portion rather than the fit, the row says so. An ingredient that cannot fit
  at all is dropped.

The math is a least-squares fit: each axis is measured as a fraction of its own
bound (so a 20 g fat shortfall is not swamped by the larger carb numbers), and
the suggested amount is the closed-form minimiser of the residual, then clamped
by the ceilings and by a plausible portion size, and rounded to something
weighable — stepping *down* rather than up if rounding would breach a ceiling.
Results are ranked by the share of the remaining shortfall each one closes.
Suggested ingredients land in an "Extras" meal so the plan structure stays
intact.

## Layout

```
src/
  types.ts              Domain model: Macros, Ingredient, Meal, MealPlan, MacroGoal
  lib/
    macros.ts           Macro arithmetic, bounds, status against a bound
    weight.ts           Weigh-ins, trailing averages, unit conversion
    goalTemplates.ts    Starting-point shapes; applying figures without
                        adding bounds
    fit.ts              The reverse fit — floors as work, ceilings as limits
    tdee.ts             Mifflin-St Jeor energy estimate
    palette.ts          Macro -> categorical color slot
    storage.ts          localStorage load / save / export / import, plus the
                        migration from the old single-figure goals
    format.ts           Number and unit formatting
  state/
    reducer.ts          All state transitions
    context.ts          Store shape and context
    store.tsx           Provider, persistence, lookup maps
    useStore.ts         Hook
  components/           viz (meters, tiles, segmented bar, table), WeightChart,
                        FitFinder, …
  pages/                Goals, Ingredients, Meals, Plan, Weight
  data/seed.ts          Starter pantry, sample meals, plan and weight log
  __tests__/            110 tests over the math, bounds, goal templates, the
                        fit engine, the reducer, storage migration and rendering
```

## Units and spelling

US customary throughout: pounds for bodyweight, feet and inches for height
(entered as two boxes and read back as `5'11"`, so a stray 13 in the inches box
carries to `6'1"` rather than being rejected), ounces and cups for servings,
`cal` for energy (what nutrition labels print), US date formatting, and American
spelling. Grams remain the unit for macronutrient
amounts, since that is universal on labels. Metric is one toggle away on the
Weight and Goals screens, and the choice is remembered.

## Notes on the numbers

- Calories are stored per ingredient rather than derived, because labels rarely
  match the 4/4/9 rule exactly (fiber, alcohol, rounding). Both screens that
  take macro input show the implied figure and offer to use it.
- A bound is met when the value sits inside every end that exists, with half a
  unit of slack so a figure that *displays* as exactly the bound is never
  labeled as missing it. Clearing a floor by a mile is still "met" — a floor has
  no upper limit.
- Setting a macro to *no target* is a real state, not a zero: it is counted and
  shown, excluded from judgment, and excluded from the planner's suggestions. It
  prints as a dash, never as `0`.
- Weights are whatever you enter — if a seed ingredient says raw, weigh it raw.
  The note field on each meal is there for exactly this.
- The energy estimate is a starting point, not a prescription. Adjust it against
  how your weight actually moves over a few weeks.

## Accessibility and color

The four macros hold fixed categorical slots (protein blue, carbs orange, fat
aqua, calories yellow), validated for color-vision deficiency separation and
contrast against both the light and dark surfaces. Identity never rests on
color alone: every meter and segment carries a text label and its numbers,
status pills ship an icon and a word, and every chart on the Plan screen has a
table view beside it. Where a macro has no target, the split chart is replaced by
a sentence rather than drawn from numbers that are not there.

The weight chart uses categorical slots 1 and 2 (blue, orange), validated the
same way. Its two series are named in a legend and distinguished by mark as well
as hue — dots for the readings, a solid line for the average — and the full
reading list sits directly beneath it as the table view. Dark mode is a separately chosen set of steps, not an
inversion, and the toggle overrides the OS preference in both directions.
