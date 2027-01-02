# Adding a section

Before implementation, follow the [web design review](architecture/design.md#web-design-review).
Include the section in the mockup index and cover its entry, setup, home card,
main journeys and exit on desktop and phone. Obtain mockup approval before
integration and change the mockup first for every later design change.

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
   sections.{id}.title, sections.{id}.summary, sections.{id}.disabled (what stays
   when the member disables it), {id}.emptyTitle and {id}.emptyText.
   Keep the keys stable across languages.
4. In [sections.ts](../web/src/sections.ts) call defineSection with the API ID
   and a Lucide icon. Add the result to SECTIONS in display order. The path
   defaults to /{id}. Navigation, home, onboarding and profile use this list.
   A task on Today is a component that draws itself as the main task (HomeHero)
   or as a row (RowButton, RowLink); add it in HomePage in its place of the order.
   Whatever only reminds ("not done for a while", "time to", "expires tomorrow") is
   not a task: declare a reminder, step 8.
5. Register the landing page in [router.tsx](../web/src/router.tsx) under
   SessionGate and AppLayout using the descriptor's path. Use emptyTitle and
   emptyText after a successful empty response. Handle loading and errors
   separately. Keep heavy screens such as charts lazy. A large section loads as a
   separate file and brings its other texts with it, like Watchlists
   (web/src/watchlist/pages.ts and texts.ts, locales/{en,ru}/watchlist.json).
6. For optional first-use setup, add setupPath as in workouts and register
   the route. Redirect from the landing page until completed_section_setups
   contains the ID. On finish or skip preserve other IDs, update the profile
   and replace the setup history entry. Re-enabling must preserve completion.
   A section whose first use is one field needs no setup page: Health shows it on
   its landing page, and the API ends the setup with the first record.
7. Run `npm --prefix web test -- sections.test.tsx navigation.test.ts`.
   Add tests for the landing page, empty data, summary and any setup.
   Verify enabled and disabled states, both languages, themes and screen sizes.
   Check the build budget, compare the screens with their mockups and update
   the architecture.
8. Reminders need no table, switch or block of the section's own. Declare its kinds as
   `REMINDERS` (backend/app/services/reminders/kinds.py explains the four triggers)
   and add them to registry.py there. The functions a kind gets only tell facts and
   filter by the member; test that with a second user. Give a kind an importance: it
   decides the place on Today until the member changes it. On the website add each kind
   to web/src/reminders/kinds.ts, and `/api/v1/reminders` to what the section refetches
   after the change that closes the reminder. Its words are in
   locales/{en,ru}/reminders.json: `name`, `title` and `action` for every kind; `last`
   and `none` for one that knows the last time; `daily` for a repeating one; `count`,
   `rule` and `about` for a waiting one; `rule`, `ask` and `again` for a `since_last`
   one (what is counted and what starts the count again); `due` for records. The rules:
   [backend.md](architecture/backend.md), "Reminders".
9. People to hand something to are the member's friends, one list for every section.
   Check `are_friends` (backend/app/services/friends.py) before storing the person in the
   section's own column, and register `on_parting` to return it to its owner when the two
   part or one of them asks to delete their account. The daily job has no routers, so
   services/account_deletion.py imports the module that registers. On the website
   `useFriends` gives the list and `/profile/friends` is where friends are added.
10. What the section wants done on a day goes into the plan of the day, not into a list of
   its own on Today. The record stays in the section, the plan only places it. Write a
   `SectionLink` (backend/app/services/planner/contract.py) and add it to sections.py
   there. Its `sync` brings the items of the days shown with `publish(Entry(...))`: the same
   `source_ref` updates the item and never doubles it, so no job is needed. Call `finish`
   when the record is done in the section. `on_done`, `on_undone`, `on_skip`, `on_move` and
   the others say what happened in the plan. Set `fixed_day` when the section plans the days
   itself, and `completion=SECTION` with a `link` when only the section can mark it done.
   Check in every hook that the member may still change the record, and that a friend it was
   handed to may do it. Remove the items when the member leaves what the section shares. A
   reminder about the same thing uses the kind as the `source_ref`, so Today shows it once.
   On the website add the section to web/src/planner/sources.ts, its colours to planner.css
   and its name to `sources` in locales/{en,ru}/planner.json.
11. Decide what a member's own assistant may do there. Add the three permissions to
   `AssistantPermission`, each operation to `OPERATIONS` or `LEFT_OUT`
   (backend/app/services/assistants/access.py; a test names the forgotten ones), the tools
   to a file of the section in catalog/ there and the rules to
   assistant_texts/connected_guide_{id}.{en,ru}.md. Data that a contract forbids to AI
   applications is taken out in answers.py. Whatever deletes or reaches another person
   takes two calls. On the website add `may.{id}Text` to
   locales/{en,ru}/assistants.json and a name for each change to `NAMES` in
   web/src/assistants/Actions.tsx. The rules: [api.md](architecture/api.md#assistant).
