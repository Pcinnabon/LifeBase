# Workouts, the next version 🚧

Agreed with the author in step 11.2 ([#293](https://github.com/Pcinnabon/LifeBase/issues/293)), built in step 11.5 ([#210](https://github.com/Pcinnabon/LifeBase/issues/210)). The website and the API still follow [data-model.md](data-model.md) and format version 1 ([program-format.md](../program-format.md)). When 11.5 is done, move this page into those documents and delete it. The look is in [design.md](design.md), the boards are `T5`, `TRAIN`, `PROG` and `CAL`.

## What changes

- **One entity.** Programs and practices (checklists) become one kind with one format. Everything beyond one exercise with one set is optional.
- **No phases.** A program has a length in workouts. When it is over it goes round again and the member chooses: build the next one with an assistant, repeat it, or archive it. Raising the load is the assistant's work, not a table for months ahead.
- **Variants** (A, B, C) take turns each time their workout comes, not week by week.
- **Stages.** Up to three per variant, for example warm-up, main part, cool-down. The member or the assistant names them. A stage is required or optional: the 70% rule counts only the sets of required stages.
- **To failure** is a kind of set, next to repetitions and time.
- **Versions.** Changing a program, its days or its length makes a new version from that day on. Past days keep the version they were planned by. The streak and the completion rate go on, only the count of workouts in the program starts over.
- **Removed:** moving the plan, the offer to go back after a break, copying the load of another phase (`workouts.editor.copyPrevious`). Today offers any workout of the program instead.
- **Two skip reasons:** "I can't" (outside the completion rate, the streak stays) and "I don't feel like it" (a missed day).
- **Not recorded:** what was really done in a set ([#109](https://github.com/Pcinnabon/LifeBase/issues/109) stays in the backlog).

## Format 2

One JSON document, `format` `lifebase.program`, `version` 2.

| Where | Field | Rules |
| --- | --- | --- |
| Program | `name` | 1-100 characters |
| | `description` | optional, up to 500: when to raise the load |
| | `days_per_week` | optional, 1-7 |
| | `total_workouts` | optional, 1-200; without it the program has no end |
| | `workouts` | 1-7, they take turns |
| Workout | `name` | 1-60 characters |
| | `variants` | 1-5; the app adds the letters |
| Variant | `stages` | 1-3, at least one required |
| | `short` | optional, `true` for the short version a member picks on a busy day |
| Stage | `name` | up to 60 characters, may be left out when there is one stage |
| | `required` | optional, `true` by default |
| | `exercises` | 1-30 |
| Exercise | `name` | 1-100 characters |
| | `hint` | optional, up to 100, always visible in the session |
| | `description` | optional, up to 500, opens on a tap |
| | `per_side` | optional, repetitions or time are for each side |
| | `rest_seconds` | optional, 0-1800; 0 is the same as none |
| | `sets` | entries in order, at most 20 sets together |
| Set | `count` | optional, equal sets in a row, 1 by default |
| | `reps`, `reps_max` | repetitions or a range |
| | `duration_seconds` | time |
| | `to_failure` | `true` for a set to failure |
| | `weight_kg` | optional, above 0; one dumbbell of a pair |
| | `note` | optional |

- Every set has repetitions, time or `to_failure`. One exercise never mixes repetitions and time.
- The editor writes zero repetitions as `to_failure` and leaves out a zero weight.
- `picture` is reserved in an exercise for the code of a picture. Its source is decided after Stage 11.
- An unknown field is left out and named in the preview. Any other mistake rejects the program, and the answer lists every mistake with its place: workout, variant, stage, exercise. As everywhere, the API returns codes and values, the clients hold the words.

## The assistant

There is no built-in AI. The app gives a text to copy or a file to download, the member talks to any assistant and brings back JSON as a file or as text. The first request asks about equipment before anything else and keeps the program as simple as the goal allows. The update request adds the current program and the results: dates, sets done, missed days with reasons and notes. It never holds the member's name or email, and the page lists what is inside before the member copies it. The approved texts are in [design/mockups/prompts](../../design/mockups/prompts/program-create.ru.md). This covers [#110](https://github.com/Pcinnabon/LifeBase/issues/110).

## Order of work

1. API and data, with the old screens still working.
2. Conversion of existing programs, after a backup and a check on a copy. The load of the current phase becomes the program and the other phases are offered as a file. Practices become programs without an end, their short version a variant with `short`. Logged workouts keep their own copy of the plan, so history does not change.
3. Screens.

The weekday bug is fixed together with versions: `is_scheduled()` in `backend/app/services/workouts.py` compares past days with today's weekdays, so changing the days rewrites past statistics.

**Open for step 11.5:** the tables for versions, whether files of version 1 are still accepted and converted, the shape of the endpoints under the rule of backward compatibility.
