# Workouts, the next version 🚧

Agreed with the author in step 11.2 ([#293](https://github.com/Pcinnabon/LifeBase/issues/293)), built in step 11.5 ([#210](https://github.com/Pcinnabon/LifeBase/issues/210)). ✅ The API and the data are done: how they work is in [data-model.md](data-model.md), [backend.md](backend.md) and [program-format.md](../program-format.md). 🚧 The website still shows the old pages. When the new screens are done, delete this page. The look is in [design.md](design.md), the boards are `T5`, `TRAIN`, `PROG` and `CAL`.

## What changes

- **One entity.** Programs and practices (checklists) become one kind with one format. Everything beyond one exercise with one set is optional.
- **No phases.** A program has a length in workouts. When it is over it goes round again and the member chooses: build the next one with an assistant, repeat it, or archive it. Raising the load is the assistant's work, not a table for months ahead.
- **Variants** (A, B, C) take turns each time their workout comes, not week by week.
- **Stages.** Up to three per variant, for example warm-up, main part, cool-down. The member or the assistant names them. A stage is required or optional: the 70% rule counts only the sets of required stages.
- **To failure** is a kind of set, next to repetitions and time.
- **Versions.** Changing a program, its days or its length makes a new version from that day on. Past days keep the version they were planned by. The streak and the completion rate go on. The count of workouts ("8 of 12") starts over with a new program from an assistant or when the member repeats the program, not with a small edit.
- **Removed:** moving the plan, the offer to go back after a break, copying the load of another phase (`workouts.editor.copyPrevious`). Today offers any workout of the program instead.
- **Two skip reasons:** "I can't" (outside the completion rate, the streak stays) and "I don't feel like it" (a missed day).
- **Not recorded:** what was really done in a set ([#109](https://github.com/Pcinnabon/LifeBase/issues/109) stays in the backlog).

## Format 2

Described in [program-format.md](../program-format.md). What the screens add to it:

- The editor writes zero repetitions as `to_failure` and leaves out a zero weight.
- `picture` is reserved in an exercise for the code of a picture. Its source is decided after Stage 11.
- The page names the fields the check left out, and lists every mistake with its place in the member's language.

## The assistant

There is no built-in AI. The app gives a text to copy or a file to download, the member talks to any assistant and brings back JSON as a file or as text. The first request asks about equipment before anything else and keeps the program as simple as the goal allows. The update request adds the current program and the results: dates, sets done, missed days with reasons and notes. It never holds the member's name or email, and the page lists what is inside before the member copies it. The approved texts are in [design/mockups/prompts](../../design/mockups/prompts/program-create.ru.md). This covers [#110](https://github.com/Pcinnabon/LifeBase/issues/110).

## What is left

1. The screens by the boards, on the new fields of the API.
2. Then remove the old pages, `schemas/old_pages.py`, `services/old_pages.py`, the endpoints and the fields marked "Old pages only" in the API.
