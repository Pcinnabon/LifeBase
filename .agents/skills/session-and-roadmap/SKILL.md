---
name: session-and-roadmap
description: What to do at the start of a LifeBase session that changes the project (read the project notes, fetch origin/main without switching a busy checkout, find the current roadmap step, check due backlog issues, report to the author), plus the review before a roadmap stage, the way product questions are asked and recorded, and what to do at the end of a stage. Use before starting or continuing work on a roadmap step, a feature or a fix, before planning a stage, when a technical choice depends on a product decision, and when a step or stage ends. Not needed for a question, research or a small check.
---

# Session start, roadmap review, product decisions, end of a stage

Knowledge lives in the repository, not in a chat. Every decision that should outlive the current session goes into the matching document (`docs/architecture/`, `docs/DEVELOPMENT.md`), a skill or a GitHub issue (skill `github-issues`). `AGENTS.md` takes only rules that every session needs.

**Not for questions.** For a question, research, advice or a small check, skip this routine and answer directly ("First: what kind of request is it" in `AGENTS.md`).

## At the start of work

1. Read the short `private/product-notes.md` index (if present). From `docs/` read only the topic documents that the table in `AGENTS.md` names for the task, never all of them. In a linked worktree, locate the primary checkout with `git worktree list`. Keep one private index there.
2. Fetch `origin/main` and read the current pointer with `git show origin/main:ROADMAP.md`. For new work fast-forward a free, clean main checkout or create a branch in a separate worktree from the fetched tip. Never switch a busy checkout. For an existing PR continue on its branch.
3. Read only the active stage in `ROADMAP.md` and its current issue. Read only the linked decisions for that topic in `private/decisions/<stage>/`. Consult `private/archive/` for unresolved history. For design work use `npm --prefix web run mockups` and open only the relevant index entry, target tab and referenced shared components.
4. When starting a new roadmap step, review the titles of the open `backlog` issues (`gh issue list --label backlog`) for items that are due. Skip this when continuing a step or fixing a bug.
5. Tell the author, in Russian, where the project stands.

Keep the context light while doing this: read only the files the step needs.

## Before starting a stage

Review the active file and GitHub milestones for dependencies:

- stage order and dependencies between stages;
- gaps: security, privacy, two languages, tests, deployment, documentation, readiness for mobile apps;
- outdated items and due `backlog` issues.

Then:

1. Propose corrections to the author first.
2. Only after they are agreed and recorded in the relevant milestone, propose a plan of small steps for the stage, starting with any due `backlog` issues.
3. Every step of the agreed plan gets an issue in the stage's milestone.
4. Do not start work before the author agrees.

Reviewing the roadmap before a stage gets its own session.

## Product decisions belong to the author

Record each round in `private/product-notes.md` (excluded from Git). Summarize confirmed answers in linked topic files, distinguish pending questions and archive the full round before shortening the index. Keep operational information in `private/operations.md`.

- As part of every roadmap review, read it, add the questions the active stage raises, and ask the author the ones due by the coming stage.
- Ask early and generously: before a stage or step, every question whose answer could change a technical decision, the plan or cause rework later. For each, state what changes under each likely answer.
- Ask every question of the round as one questionnaire (see "Questionnaires" below). Give the effect of each choice, a recommendation and room for an own answer.
- Never silently assume a product decision. When a technical choice depends on an unrecorded answer, ask first.
- The resulting decisions (impersonal, without personal details) go into the matching topic document or the roadmap.

## Questionnaires

The author answers by clicking. Never send a plain list of questions that has to be answered by typing codes like "1A 2B", not even for a single round or as a supplement.

- **At least one question about something visual** (look, layout, colour, wording on a screen, motion): the whole round is one page in the browser.
  - Show every option of a visual question as it would look: screenshots side by side, "before and after" for a change, a live frame with a replay button for motion. Cover both themes, and the desktop where it differs.
  - Each question has a plain-language description of the situation, options with their effect, the recommended one marked and a field for an own answer. Do not make the author look up screen codes to understand it.
  - Answers save themselves to a file, and a "Done" button ends the round. Approval of a group is a question on the same page.
  - Start from the newest `private/decisions/<stage>/round-N/` in the primary checkout (`form.html`, `questions.js`, `server.mjs`). A new round gets its own folder, earlier answers are never overwritten. Without a previous round, build the same small page.
  - Render the page once and look at it, then open it for the author in the built-in browser.
- **Everything is clear from text:** use the chat's own questionnaire with clickable options (in Claude Code the `AskUserQuestion` tool). More questions than one form holds are asked in consecutive forms.
- An agent without such a form uses the browser page for text questions too.

## Step and stage handoff

1. Record decisions and verify acceptance with the author. Apply the full web design review rules in `docs/architecture/design.md`. A single approved journey never unlocks the rest of the stage.
2. Follow the mandatory handoff below in the final PR, including the reviewed files from `design/mockups/` and their checks together with the pointer. Never move the pointer for workspace maintenance. Keep only the remaining active stage in `ROADMAP.md`. Move the current marker and issue together. At a stage change replace the contents with the next approved stage or its review task pending agreement.
3. After merge verify the new pointer and issue status. Close the finished milestone when all its work is complete.

Only when a step's last PR is merged, suggest starting a new session for the next step, with a first message that names the stage, the step and its issue.

**Mandatory handoff.** In the last PR of each step, after author approval of its deliverables, remove the finished step and move the current marker to the next agreed step and issue. At a stage boundary replace the file with the next agreed stage only. If agreement is pending, list only the incoming stage review. Never advance on a partial PR. Verify the pointer after merge. Include the reviewed boards, their checks and this handoff in the same final PR. Maintenance PRs leave the step unchanged.

## Sessions and the current step

- **One agent session per roadmap step**, not per stage and not per PR: a step done in several parts (PRs) stays in one session until its last part is merged. Every request sends the whole context again, so a long session makes each step more expensive; knowledge lives in the repository, so a fresh session loses nothing. Only when a step's last PR is merged does the agent suggest starting a new session for the next step (with a first message that names the stage, the step and its issue). Reviewing the roadmap before a stage gets its own session.
- **Current work:** read `ROADMAP.md` from freshly fetched `origin/main` before starting new work. Use a separate worktree when another session owns the checkout. It contains only the active stage, with one current step. Follow its linked issue. GitHub milestones hold later work and closed issues preserve history.
- **Product questions:** ask them as a questionnaire (see "Questionnaires"), in rounds, and record answers in the primary checkout's `private/product-notes.md`. Keep it as a short index to current decisions by topic in `private/decisions/<stage>/`. Preserve superseded material in `private/archive/`. Never assume a product decision.
