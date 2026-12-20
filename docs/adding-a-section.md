# Adding a section

Before implementation, follow the [web design review](ARCHITECTURE.md#web-design-review).
Include the section in the mockup index and cover its entry, setup, home card,
main journeys and exit on desktop and phone. Obtain full mockup approval before
building the matching showcase and full showcase approval before integration.
Keep the mockup and showcase in sync for every design change.

Use Watchlist for a simple section or Workouts for one with setup and a live
home summary. The registry controls presentation and order. The API controls
which sections a member has enabled and which setups they have completed.

1. Add the section ID to the backend Section enum and check database constraints,
   profile validation and migrations. Decide whether existing members need a
   backfill. Protect personal data and test isolation. Follow the
   [API checklist](../.agents/skills/new-endpoint/SKILL.md) to export OpenAPI
   and regenerate the web client. Never edit generated.ts by hand.
2. Add the ID to each theme's section palette in design/tokens.json if missing.
   Run `npm --prefix web run tokens:generate` from the repository root.
   Use data-section with the ID and the tone utilities for section colours.
3. In both web/src/locales/{en,ru}/translation.json files supply
   sections.{id}.title, sections.{id}.summary, {id}.emptyTitle and {id}.emptyText.
   Keep the keys stable across languages.
4. In [sections.ts](../web/src/sections.ts) call defineSection with the API ID
   and a Lucide icon. Add the result to SECTIONS in display order. The path
   defaults to /{id}. Navigation, home, onboarding and profile use this list.
   An optional HomeSummary component runs only for an enabled card. Keep it
   small and avoid nested links or buttons inside the card link.
5. Register the landing page in [router.tsx](../web/src/router.tsx) under
   SessionGate and AppLayout using the descriptor's path. Use emptyTitle and
   emptyText after a successful empty response. Handle loading and errors
   separately. Keep heavy screens such as charts lazy.
6. For optional first-use setup, add setupPath as in workouts and register
   the route. Redirect from the landing page until completed_section_setups
   contains the ID. On finish or skip preserve other IDs, update the profile
   and replace the setup history entry. Re-enabling must preserve completion.
7. Run `npm --prefix web test -- sections.test.tsx navigation.test.ts`.
   Add tests for the landing page, empty data, summary and any setup.
   Verify enabled and disabled states, both languages, themes and screen sizes.
   Check the build budget and update the architecture and verify showcase parity.
