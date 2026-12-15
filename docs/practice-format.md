# Practice file format

A LifeBase practice is a simple checklist done on chosen days: morning exercises, stretching, a breathing routine. It is one JSON file. A member uploads it on the website, downloads it to keep or share, or asks an AI assistant to write one. This page describes the format, version 1. The API checks every file against the same rules (`PracticeDefinition` in `backend/app/schemas/programs.py`, also published as the `PracticeDefinition` component of `docs/api/openapi.json`). A broken file is rejected as a whole, and the error names the exact place of each problem.

The file holds the checklist only. The member's own days of the week are chosen in LifeBase, so the same file works for anyone. A member may do several practices, each on its own days, next to workout programs or without any (programs have their own format: [program-format.md](program-format.md)).

## How a practice works

- **Every day is the same checklist.** A practice has no phases or plan: each scheduled day the member opens it and ticks the items off. An item with a duration gets a timer that ticks it off when it ends (each side in turn for `per_side`).
- **Two versions.** `items` is the full version. `short_items` is an optional short version for days with less time (fewer items or smaller doses). The member picks the version each day.
- **A day counts** when at least 70% of its items are done. Counted scheduled days in a row make a **streak**; a day off the schedule never breaks it.
- **A running practice can be changed.** An edited file (or the website's editor) replaces its document; days already logged keep their checklist.

## Fields

### Practice (the top level)

| Field | Type | Required | Rules |
|---|---|---|---|
| `format` | string | yes | Always `"lifebase.practice"` |
| `version` | integer | yes | Always `1` |
| `name` | string | yes | 1-100 characters |
| `description` | string | no | Up to 4000 characters: what it is for, how long it takes, equipment |
| `items` | list of Item | yes | 1-40 items: the full version |
| `short_items` | list of Item | no | Up to 40 items: the short version; leave out (or empty) for none |

### Item

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `tip` | string | no | Up to 500 characters |
| `dose` | Dose | yes | How much to do |

### Dose

| Field | Type | Required | Rules |
|---|---|---|---|
| `reps_min` | integer | * | 1-1000: repetitions, or the lower end of a range |
| `reps_max` | integer | no | 1-1000, not less than `reps_min`: the upper end of a range |
| `duration_seconds` | integer | * | 1-7200: time; the item gets a timer |
| `weight_kg` | number | no | 0-1000: a weight, in kilograms |
| `per_side` | boolean | no | `true` when reps or time are for each side; default `false` |
| `note` | string | * | Up to 100 characters: anything the fields cannot say ("slowly", "with a band") |

\* A dose needs at least one of `reps_min`, `duration_seconds` or `note`.

### General rules

- Units: kilograms and seconds. Text is plain text in any language; LifeBase does not translate a practice.
- Unknown fields are errors, not ignored: check the spelling of every field name.
- Optional fields can be left out; the API fills in the defaults, so a downloaded file shows every field.

## Example

```json
{
  "format": "lifebase.practice",
  "version": 1,
  "name": "Morning exercises",
  "description": "About 10 minutes, no equipment. The short version takes about 4 minutes.",
  "items": [
    { "name": "Neck rolls", "tip": "Slowly.", "dose": { "reps_min": 5, "per_side": true } },
    { "name": "Arm circles", "dose": { "reps_min": 10 } },
    { "name": "Bodyweight squats", "tip": "Heels on the floor.", "dose": { "reps_min": 12 } },
    { "name": "Plank", "dose": { "duration_seconds": 30 } },
    { "name": "Side plank", "dose": { "duration_seconds": 20, "per_side": true } }
  ],
  "short_items": [
    { "name": "Arm circles", "dose": { "reps_min": 10 } },
    { "name": "Plank", "dose": { "duration_seconds": 30 } }
  ]
}
```

## Asking an AI assistant for a practice

Give the assistant this page (or its link) and describe what you need, for example:

> Write a LifeBase practice in the format described on this page: a 10-minute morning mobility routine without equipment, with a 4-minute short version. Write the names and tips in English. Answer with the JSON file only.

Then upload the file in LifeBase. If something does not match the format, the website shows where the problem is; give that message back to the assistant to fix the file.
