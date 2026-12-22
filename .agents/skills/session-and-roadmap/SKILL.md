---
name: session-and-roadmap
description: What to do at the start of every LifeBase session (read the project notes, fetch origin/main without switching a busy checkout, find the current roadmap step, check due backlog issues, report to the author), plus the review before a roadmap stage, the way product questions are asked and recorded, and what to do at the end of a stage. Use at the very start of a session, before planning a stage, when a technical choice depends on a product decision, and when a stage ends.
---

# Session start, roadmap review, product decisions, end of a stage

Knowledge lives in the repository, not in a chat. Every decision that should outlive the current session goes into `AGENTS.md`, `docs/ARCHITECTURE.md` or a GitHub issue (see "Task tracking" in `AGENTS.md`).

## At the start of a session

1. Read `AGENTS.md`, `docs/ARCHITECTURE.md` and the short `private/product-notes.md` index (if present). In a linked worktree, locate the primary checkout with `git worktree list`. Keep one private index there.
2. Fetch `origin/main` and read the current pointer with `git show origin/main:ROADMAP.md`. For new work fast-forward a free, clean main checkout or create a branch in a separate worktree from the fetched tip. Never switch a busy checkout. For an existing PR continue on its branch.
3. Read only the active stage in `ROADMAP.md` and its current issue. Read only the linked decisions for that topic in `private/decisions/<stage>/`. Consult `private/archive/` for unresolved history. For design work use `npm --prefix web run mockups` and open only the relevant index entry, target tab and referenced shared components.
4. Review the open `backlog` issues (`gh issue list --label backlog`) for items that are due.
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
- Show every question of the round directly in one visible chat message. Number questions and letter the choices. Include the effect of each choice, a recommendation and Other. A form may supplement the message. Never rely on a form alone. Accept one reply for the round.
- Never silently assume a product decision. When a technical choice depends on an unrecorded answer, ask first.
- The resulting decisions (impersonal, without personal details) go into `docs/ARCHITECTURE.md`, `AGENTS.md` or the roadmap.

## Step and stage handoff

1. Record decisions and verify acceptance with the author. Apply the full web design review rules in `docs/ARCHITECTURE.md`. A single approved journey never unlocks the rest of the stage.
2. Follow the mandatory `AGENTS.md` handoff in the final PR, including the reviewed files from `design/mockups/` and their checks together with the pointer. Never move the pointer for workspace maintenance. Keep only the remaining active stage in `ROADMAP.md`. Move the current marker and issue together. At a stage change replace the contents with the next approved stage or its review task pending agreement.
3. After merge verify the new pointer and issue status. Close the finished milestone when all its work is complete.

Only when a step's last PR is merged, suggest starting a new session for the next step, with a first message that names the stage, the step and its issue.
