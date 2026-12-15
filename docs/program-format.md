# Workout program file format

A LifeBase workout program is one JSON file. A member uploads it on the website, downloads it to keep or share, or asks an AI assistant to write one. This page describes the format, version 1. The API checks every file against the same rules (`ProgramDefinition` in `backend/app/schemas/programs.py`, also published as the `ProgramDefinition` component of `docs/api/openapi.json`). A broken file is rejected as a whole, and the error names the exact place of each problem.

The file holds the program only. The member's own schedule (days of the week, start date) is chosen in LifeBase when the program starts, so the same file works for anyone. A member may train by several programs at once, each on its own days: for example a strength program and a separate one for sport-specific drills (coordination, endurance, work with a racket or a ball). Write one file per program. Simpler checklists done on chosen days (morning exercises, stretching) are practices, with their own format: [practice-format.md](practice-format.md).

## How a program runs

- **Workouts follow one another in order.** A *program week* is `workouts_per_week` workouts, whatever calendar days they fall on. A missed workout is not skipped: the plan waits for it (LifeBase may move the plan back after a long break).
- **Phases** cover program weeks in order: the first phase lasts its `weeks`, then the next one starts. After the last week the last phase repeats until the member archives the program.
- **Day types** take turns workout by workout: with day types A, B and C the workouts go A, B, C, A, B, C, ... The number of day types does not have to match `workouts_per_week`.
- **Variants** of a day type take turns week by week: in program week 1 every day type uses its first variant, in week 2 its second, and so on, starting over after the last. Variants change the exercises while the phases raise the load. A day type with one variant always does the same exercises.
- **Every exercise has one load per phase**, in the order of the phases.
- **Warmup** is a checklist before the workout: the day type's common items first, then the variant's own items.
- **A running program can be changed.** An edited file (or the website's editor) replaces the document of an active program; workouts already logged keep what was planned for them, and the coming workouts follow the new document from the member's place in the plan, so reordering or removing day types, variants or phases can change which workout comes next.

## Fields

### Program (the top level)

| Field | Type | Required | Rules |
|---|---|---|---|
| `format` | string | yes | Always `"lifebase.program"` |
| `version` | integer | yes | Always `1` |
| `name` | string | yes | 1-100 characters |
| `description` | string | no | Up to 4000 characters: who the program is for, equipment, how to progress |
| `workouts_per_week` | integer | yes | 1-7 |
| `phases` | list of Phase | yes | 1-12 phases, at most 104 weeks together |
| `day_types` | list of Day type | yes | 1-7 day types |

### Phase

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `note` | string | no | Up to 500 characters: the goal of the phase |
| `weeks` | integer | yes | 1-52 |

### Day type

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters, for example `"Day A"` |
| `focus` | string | no | Up to 200 characters: what the day trains |
| `warmup` | list of Warmup item | no | Up to 30 items, common to every variant |
| `variants` | list of Variant | yes | 1-10 variants |

### Variant

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `warmup` | list of Warmup item | no | Up to 30 items, after the day type's warmup |
| `exercises` | list of Exercise | yes | 1-30 exercises, in the order they are done |

### Exercise

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `tip` | string | no | Up to 500 characters: technique, what to watch |
| `loads` | list of Load | yes | Exactly one per phase |

### Load (an exercise in one phase)

| Field | Type | Required | Rules |
|---|---|---|---|
| `sets` | integer | yes | 1-20 |
| `reps_min` | integer | * | 1-1000: repetitions per set, or the lower end of a range |
| `reps_max` | integer | no | 1-1000, not less than `reps_min`: the upper end of a range; leave out for exact reps |
| `duration_seconds` | integer | * | 1-7200: time per set (a plank, a hold) |
| `weight_kg` | number | no | 0-1000: the weight, in kilograms |
| `per_side` | boolean | no | `true` when reps or time are for each side (each leg, each arm); default `false` |
| `rest_seconds` | integer | no | 0-1800: rest after each set; leave out for the app's default |
| `note` | string | * | Up to 100 characters: anything the fields cannot say ("from the knees", "slow lowering", "per hand") |

\* A load needs at least one of `reps_min`, `duration_seconds` or `note`. Reps and a duration can go together (10 reps within 40 seconds).

### Warmup item

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `tip` | string | no | Up to 500 characters |
| `dose` | Dose | yes | How much to do once |

A **dose** has the same fields as a load without `sets` and `rest_seconds`: `reps_min`, `reps_max`, `duration_seconds`, `weight_kg`, `per_side`, `note`, with the same rules.

### General rules

- Units: kilograms and seconds. Text is plain text in any language; LifeBase does not translate a program.
- Unknown fields are errors, not ignored: check the spelling of every field name.
- Optional fields can be left out; the API fills in the defaults, so a downloaded file shows every field.

## Example

A small program: 3 workouts a week, two phases, two day types. Day A has two variants, so its exercises change every week.

```json
{
  "format": "lifebase.program",
  "version": 1,
  "name": "Home basics",
  "description": "Bodyweight program for beginners. Needs a mat and a chair.",
  "workouts_per_week": 3,
  "phases": [
    { "name": "Learning", "note": "Learn the moves, stop two reps short of failure.", "weeks": 2 },
    { "name": "Building", "weeks": 4 }
  ],
  "day_types": [
    {
      "name": "Day A",
      "focus": "push and core",
      "warmup": [
        { "name": "Arm circles", "dose": { "reps_min": 10, "per_side": true } },
        { "name": "Marching in place", "dose": { "duration_seconds": 60 } }
      ],
      "variants": [
        {
          "name": "Push-ups",
          "exercises": [
            {
              "name": "Push-ups",
              "tip": "Body in one straight line.",
              "loads": [
                { "sets": 2, "reps_min": 6, "reps_max": 8, "note": "from the knees" },
                { "sets": 3, "reps_min": 8, "reps_max": 12 }
              ]
            },
            {
              "name": "Plank",
              "loads": [
                { "sets": 2, "duration_seconds": 20, "rest_seconds": 45 },
                { "sets": 3, "duration_seconds": 40, "rest_seconds": 45 }
              ]
            }
          ]
        },
        {
          "name": "Dips",
          "warmup": [{ "name": "Wrist rolls", "dose": { "reps_min": 10 } }],
          "exercises": [
            {
              "name": "Chair dips",
              "loads": [
                { "sets": 2, "reps_min": 6 },
                { "sets": 3, "reps_min": 8, "reps_max": 10 }
              ]
            },
            {
              "name": "Side plank",
              "loads": [
                { "sets": 1, "duration_seconds": 15, "per_side": true },
                { "sets": 2, "duration_seconds": 25, "per_side": true }
              ]
            }
          ]
        }
      ]
    },
    {
      "name": "Day B",
      "focus": "legs",
      "variants": [
        {
          "name": "Squats and lunges",
          "exercises": [
            {
              "name": "Squats",
              "loads": [
                { "sets": 2, "reps_min": 10, "reps_max": 12 },
                { "sets": 3, "reps_min": 12, "reps_max": 15, "rest_seconds": 60 }
              ]
            },
            {
              "name": "Reverse lunges",
              "loads": [
                { "sets": 2, "reps_min": 6, "per_side": true },
                { "sets": 3, "reps_min": 8, "per_side": true, "weight_kg": 4, "note": "dumbbell in each hand" }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

Here the workouts go: week 1 A (push-ups), B, A (push-ups); week 2 B, A (dips), B; and so on. Weeks 1-2 use the first load of every exercise, weeks 3-6 and any week after them the second.

A full sample program, in English and in Russian, is in `backend/app/program_samples/`; members pick it on the website.

## Asking an AI assistant for a program

Give the assistant this page (or its link) and describe what you need, for example:

> Write a LifeBase workout program in the format described on this page. Goal: general strength at home, 3 workouts a week, 45 minutes each, equipment: a pair of 5 kg dumbbells and a pull-up bar. 12 weeks in 3 phases. Write the names and tips in English. Answer with the JSON file only.

Then upload the file in LifeBase. If something does not match the format, the website shows where the problem is; give that message back to the assistant to fix the file.
