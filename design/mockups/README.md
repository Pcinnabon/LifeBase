# Design workspace

Run `npm ci --prefix web` once in a clean checkout. From the repository root run
`npm --prefix web run mockups` and open http://127.0.0.1:5175/.
The local preview serves only the board files and their design dependencies.
Open through the preview so that Russian labels resolve. This is separate from
the product build and uses no sign-in or backend.

- Start at `hub.html`. Use `navigation.html` for screen IDs and `map.html` for journeys.
- Numbered sheets record scope and missing variants. A placeholder is not approval.
- Use `system.html` and shared components in `frames/` for new states.
  Keep the board and frame together in a review. Preserve existing URL fragments.
- Use generated theme roles from `web/src/styles/tokens.css`. The B references
  are historical samples with fixed palettes. Film art uses a generic poster.
  Older authoring sources and one-off generators are not required.
- Use fictional examples only. Put Russian copy in `locales/ru/boards.json`.
  A marker such as `{{ru.hab}}` expands literally before parsing HTML or JS.
  Use descriptive English keys for new text. Keep markup, quotes and executable
  syntax outside labels. Only trusted, reviewed source files belong here.

Run `npm --prefix web run mockups:check` with Edge on Windows or Playwright
Chromium on Linux. The check visits each sheet and frame, tests local link
targets and font loading, and exercises the four implemented journeys in
both languages, themes and widths. Update the state counts in `check.mjs`
when adding states. Review interactions, visuals, motion, contrast and
fragment destinations separately under the architecture review rules.
