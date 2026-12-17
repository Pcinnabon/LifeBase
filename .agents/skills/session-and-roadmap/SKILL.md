---
name: session-and-roadmap
description: What to do at the start of every LifeBase session (read the project notes, sync main, find the current roadmap step, check due backlog issues, report to the author), plus the review before a roadmap stage, the way product questions are asked and recorded, and what to do at the end of a stage. Use at the very start of a session, before planning a stage, when a technical choice depends on a product decision, and when a stage ends.
---

# Session start, roadmap review, product decisions, end of a stage

Knowledge lives in the repository, not in a chat. Every decision that should outlive the current session goes into `AGENTS.md`, `docs/ARCHITECTURE.md` or a GitHub issue (see "Task tracking" in `AGENTS.md`).

## At the start of a session

1. Read `AGENTS.md`, `docs/ARCHITECTURE.md` and `private/product-notes.md` (if present).
2. Switch to `main` and pull.
3. Find the first roadmap stage and step not marked done.
4. Review the open `backlog` issues (`gh issue list --label backlog`) for items that are due.
5. Tell the author, in Russian, where the project stands.

Keep the context light while doing this: read only the files the step needs.

## Before starting a stage

Review the whole roadmap, not only the current stage:

- stage order and dependencies between stages;
- gaps: security, privacy, two languages, tests, deployment, documentation, readiness for mobile apps;
- outdated items and due `backlog` issues.

Then:

1. Propose corrections to the author first.
2. Only after they are agreed and written into `AGENTS.md`, propose a plan of small steps for the stage, starting with any due `backlog` issues.
3. Every step of the agreed plan gets an issue in the stage's milestone.
4. Do not start work before the author agrees.

Reviewing the roadmap before a stage gets its own session.

## Product decisions belong to the author

Product questions and the author's answers live in a local file, `private/product-notes.md` (excluded from Git).

- As part of every roadmap review, read it, add the questions the coming stages raise, and ask the author the ones due by the coming stage.
- Ask early and generously: before a stage or step, every question whose answer could change a technical decision, the plan or cause rework later. For each, state what changes under each likely answer.
- Ask all questions of a round at once as one questionnaire (an inline form with a button that sends every answer back where the agent's app has one, otherwise a numbered list with lettered answers the author can reply to in one message), each with a few ready answers and an "Other" free-text option. Analyse the answers and send another round in the same form while new questions appear.
- Never silently assume a product decision. When a technical choice depends on an unrecorded answer, ask first.
- The resulting decisions (impersonal, without personal details) go into `docs/ARCHITECTURE.md`, `AGENTS.md` or the roadmap.

## At the end of a stage

1. Make sure every decision and agreement from the session is written down in `AGENTS.md`, in `docs/ARCHITECTURE.md` or in an issue.
2. Mark the stage as done in the roadmap.
3. Suggest the author start a new session for the next stage.

## Between roadmap steps

Only when a step's last PR is merged, suggest starting a new session for the next step, with a first message that names the stage, the step and its issue.
