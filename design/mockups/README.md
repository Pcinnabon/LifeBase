# Design workspace

Run `npm ci --prefix web` once in a clean checkout. From the repository root run
`npm --prefix web run mockups` and open http://127.0.0.1:5175/.
The local preview serves only the board files and their design dependencies.
The preview is separate from
the product build and uses no sign-in or backend.

- Read [the design code](code.html) before editing a board. Use the current LB mark, section roles and shared catalogue variants. Frozen references document earlier layouts only.
- Start at `hub.html`. Use `navigation.html` for screen IDs and `map.html` for journeys.
- Numbered sheets record scope and missing variants. A placeholder is not approval.
- Use `system.html` and shared components in `frames/` for new states.
  Keep the board and frame together in a review. Preserve existing URL fragments.
- Use generated theme roles from `web/src/styles/tokens.css`. The B references
  are historical samples with fixed palettes. Films use the made-up posters in `posters/`
  (`DS.poster` picks one by title), any other title gets the generic `poster.svg`.
  Older authoring sources and one-off generators are not required.
- Use fictional examples only. Keep Russian UI copy directly in the HTML and JavaScript.
  The `english-only` hook exempts `design/mockups/` for this purpose.
  Write comments, documentation and identifiers in English.

Run `npm --prefix web run mockups:check` with Edge on Windows or Playwright
Chromium on Linux. The check visits each sheet and frame, tests local link
targets and font loading, and exercises the implemented journeys in
both languages, themes and widths. The later journeys use a shared canvas and separately authored topic files (titles, sharing, training, programs, tracking and recovery). The quick rating preview advances between static boards after 500 ms. Direct links to feedback states stay still for inspection. Each journey shares its tab list
in `frames/*-tabs.js` with its frame, which reports the list length via
`data-states`. Local fragments must match element IDs. Review interactions,
visuals, motion, contrast and the meaning of each destination separately
under the architecture review rules.

The web Prettier and oxlint checks exclude `design/mockups/**`. The browser
check covers the mockups independently of the production web build.

### Requests for an AI assistant

`prompts/` holds the approved Russian text behind `PROG.ai`: the request that makes a
program and the one that updates it from results. The second one repeats the format
rules of the first at `{{format_rules}}`; its results table is an invented example.
The product's own versions, in both languages, are in `backend/app/assistant_texts/`.

### Shared look

`frames/ds-app.js` and `frames/ds-app.css` hold what every screen shares: the top
bar (`DS.bar`), section tabs, bottom sheets, the large type lead, the special
moment with a drawing and the banner. Use them instead of a bar or a sheet of
your own. The rules are in the "Direction after the full review" section of
[design.md](../../docs/architecture/design.md). `variants.html` keeps the options
the author chose from and is not updated.

`frames/blocks.js` and `frames/blocks.css` group the parts of a rendered page into
white blocks. A page still renders its parts in a row; the script decides where a
block starts.

A state number in the first canvases (sign-in, onboarding, Today, Sections) comes
from the fourth column of its tab, so removing a state never renumbers the others.

### Feedback patterns

- Prefer a skeleton matching the page layout while loading known content. Use an illustrated summary with contextual text and a recovery action for whole-page failures. Keep validation beside the affected field.
- Use DS.toast for brief confirmations: a card with an icon in the section's colour and, where it helps, one optional action such as Undo. Nothing may depend on that action. Overlay it without shifting content or taking focus: above the bottom navigation on phones, so it never covers the top bar, and at the top on desktop. On the website, announce it as a status, slide it in and dismiss it automatically. Skip motion when reduced motion is enabled. Static boards show the visible instant. Keep ongoing conditions, risks and recovery actions inline.
- Keep pending actions in place and block duplicate submission. Use the same neutral button surface with error-coloured text for destructive actions, including disabled and pending variants.

### Scenario canvas

Open [Flows](flows.html) from the hub. Each path in flows-data.js starts at a
screen ID. A branch names its parent, a caption and the next path. The page
checks coverage against the current frame tabs. Alternate states include
failure cases and different starting conditions, not just button clicks.
Copy a frame ID to identify its state, device (M/D), theme (L/D) and language.
Searching for the whole ID restores the variant when a result is selected.
Hold Shift and turn the mouse wheel to move any canvas sideways.

Use the selection tool on the canvas or in the enlarged view to open the
component and its parent in the catalogue. Keep one sample per visual state.
When merging samples, preserve old fragments in the catalogue resolver.
Illustrations use the section roles in frames/art-motion.css. Contextual
illustrations inherit their section. The film, training and health drawings
keep their section colours even when viewed independently.

### Reminders

One system of reminders for every section, reviewed in `9.25.html`. Its states stand on
the canvases of Today (`H1.remind*`) and Profile (`PROFILE.reminders*`), its journeys in
the group "Напоминания" of Flows, its parts in `frames/ds-reminders.js`. A section adds
its own reminders as rows of these parts and draws no block or settings of its own.

### Friends

One list of people for every section, notes in `9.28.html`. Its states stand on the canvases
of Profile (`PROFILE.friends*`) and Today (`H1.friends*`), its journeys in the group "Друзья"
of Flows. A section that hands something to a friend chooses from this list
(`PROFILE.friends.pick`) and keeps none of its own.

### Replay

The circular arrow replays the original state of a moving preview, including
timed sign-in, name checks, saving and rating feedback. In a source board
it replays the displayed variants together. The scenario canvas also has a
per-frame control in the enlarged view. Selection previews never write an
onboarding draft. Illustration gestures use the shared motion tokens and
settle back to the unmodified SVG. The flag of a finished day waves in an
endless loop. Reduced motion leaves the drawing still.

### Expenses

`expenses-variants.html` stands apart from the boards: three variants of the main screen of
the section Expenses, on a phone and on a computer. The author chose the first, the overview
of a month.

The boards are on the journey canvas under `EXP.*`, their notes in
`9.26.html`. `frames/expenses.js` holds the way of a bank statement, `frames/expenses-more.js`
everything around it. The card of the catalogue is `C1.expenses`, the reminders on Today are
`H1.expenses`. The menu and the catalogue of the other boards show the section too.

### Storage

`storage-variants.html`: three variants of the main screen of the section Storage, on a phone and
on a computer. The author chose the first, with categories instead of places.

The boards are on the journey canvas under `STO.*`, their notes in `9.27.html`.
`frames/storage.js` holds what is at home, the shopping list, the scanner and receipts,
`frames/kitchen.js` the menu, recipes, sharing and settings. The card of the catalogue is
`C1.storage`, the reminders on Today are `H1.storage`. Parts shared with Expenses (the camera,
a read row, the steps of an assistant) take the colour of the section that shows them.

### Errands

`errands-labels.html`: the approved screens of the section Errands, kept as they were shown.

The boards are on the journey canvas under `PER.*` in `frames/errands.js`, their parts in
`frames/ds-errands.js`, their notes in `9.29.html`. They follow the approved screens and add
what came later: what is done today, the question before a tick, the settings and the transfer
through an AI assistant. The card of the catalogue is `C1.personal`, the reminders on Today
are `H1.personal`.

### Planner

`planner-variants.html`: the four variants of the main screen the author chose from, kept as
they were shown. The first one is the plan of the day.

The boards are on the journey canvas under `PLAN.*` in `frames/planner.js`, their parts in
`frames/ds-planner.js`, their notes in `9.30.html`. The plan is a page of its own in the lime
of LifeBase, opened from Today, not a section. The items, the hours, the month and the week
take their look from the website's own `web/src/planner/planner.css`, so a board and the site
cannot drift apart. What the plan gives to Today is `H1.plan`, `H1.planSoon` and `H1.rest`.
