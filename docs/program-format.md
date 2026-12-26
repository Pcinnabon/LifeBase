# Workout program file format

A LifeBase workout program is one JSON file. A member gets it from an assistant, builds it in the editor, uploads it, downloads it to keep or share. This page describes the format, version 2. The API checks every program against the same rules (`ProgramDocument` in `backend/app/schemas/program_document.py`, also published in `docs/api/openapi.json`).

One format serves everything a member trains by: a morning routine of five exercises and a strength plan of several workouts with variants and stages. Everything beyond one exercise with one set is optional.

The file holds the program only. The member's own days of the week and start date are chosen in LifeBase, so the same file works for anyone. A member may train by several programs at once, each on its own days.

## How a program runs

- **Workouts take turns** one by one: with "Upper" and "Lower" they go Upper, Lower, Upper, Lower. A missed workout is not skipped: it waits for the next day. The member can choose another workout, and the program goes on from it.
- **Variants** of a workout take turns every time their workout comes: Upper A, Lower, Upper B, Lower, Upper A. The app adds the letters.
- **A short variant** (`short`) takes no turns: the member picks it on a busy day instead of the variant whose turn it is.
- **Stages** split a workout, for example into a warm-up, a main part and a cool-down. A workout counts when 70% of the sets of its required stages are done, otherwise it is repeated. Sets of the other stages can be ticked off too, but decide nothing.
- **The length** is counted in workouts (`total_workouts`), so a missed week does not shorten a program. After the last one it goes round again until the member takes the next program, repeats this one or archives it. Without a length a program has no end, like a morning routine.
- **Raising the load** is not planned months ahead. A program holds the load for its 8-16 workouts, and then the next one is made from the results.
- **A program can be changed** at any time. The change is in force from that day on: past days stay as they were planned, and logged workouts keep their own copy of the plan.

## Fields

An optional field may be left out or be `null`.

### Program (the top level)

| Field | Type | Required | Rules |
|---|---|---|---|
| `format` | string | yes | Always `"lifebase.program"` |
| `version` | integer | yes | Always `2` |
| `name` | string | yes | 1-100 characters |
| `description` | string | no | Up to 500 characters: who it is for, when to raise the load |
| `days_per_week` | integer | no | 1-7: how often to train; the app offers as many days |
| `total_workouts` | integer | no | 1-200: the length in workouts; without it the program has no end |
| `workouts` | list of Workout | yes | 1-7, in the order of their turns |

### Workout

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-60 characters, for example `"Upper body"` |
| `variants` | list of Variant | yes | 1-5, at least one of them not `short` |

### Variant

| Field | Type | Required | Rules |
|---|---|---|---|
| `short` | boolean | no | `true` for the short version of the workout, at most one |
| `stages` | list of Stage | yes | 1-3, at least one of them required |

### Stage

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | if there are several | Up to 60 characters, for example `"Warm-up"` |
| `required` | boolean | no | `false` when its sets do not decide whether the workout counts; `true` by default |
| `exercises` | list of Exercise | yes | 1-30, in the order they are done |

### Exercise

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | yes | 1-100 characters |
| `hint` | string | no | Up to 100 characters: the short description, what to do or keep in mind, always visible |
| `description` | string | no | Up to 500 characters: the full description, how to do it, opens on a tap |
| `per_side` | boolean | no | `true` when repetitions or time are for each side |
| `rest_seconds` | integer | no | 0-1800: rest after each set; 0 is the same as none |
| `sets` | list of Set | yes | At most 20 sets together |

### Set

One entry is one set, or several equal ones in a row.

| Field | Type | Required | Rules |
|---|---|---|---|
| `count` | integer | no | 1-20: how many equal sets in a row; 1 by default |
| `reps` | integer | * | 1-1000: repetitions, or the lower end of a range |
| `reps_max` | integer | no | 1-1000, not less than `reps`: the upper end of a range |
| `duration_seconds` | integer | * | 1-7200: time |
| `to_failure` | boolean | * | `true`: as many or as long as possible |
| `weight_kg` | number | no | Above 0, up to 1000; one dumbbell of a pair |
| `note` | string | no | Up to 100 characters: anything the fields cannot say |

\* A set needs at least one of `reps`, `duration_seconds` or `to_failure`. One exercise never mixes repetitions and time.

### General rules

- Units: kilograms and seconds. Text is plain text in any language; LifeBase does not translate a program.
- An unknown field is left out, and the check names it. `picture` is reserved in an exercise for the future.
- Any other mistake rejects the whole program. The answer lists every mistake at once, each with its workout, variant, stage and exercise, so an assistant can correct them in one go.

## Example

Three workouts a week, two workouts in turn. "Upper body" has two variants, and "Legs" a short version.

```json
{
  "format": "lifebase.program",
  "version": 2,
  "name": "Home basics",
  "description": "When every set reaches the top of its range, add 1-2 kg.",
  "days_per_week": 3,
  "total_workouts": 12,
  "workouts": [
    {
      "name": "Upper body",
      "variants": [
        {
          "stages": [
            {
              "name": "Warm-up",
              "required": false,
              "exercises": [
                { "name": "Arm circles", "hint": "Forwards, then backwards", "sets": [{ "duration_seconds": 45 }] }
              ]
            },
            {
              "name": "Main part",
              "exercises": [
                {
                  "name": "Dumbbell press",
                  "hint": "Shoulder blades on the bench",
                  "description": "Lie on the bench, feet on the floor. Lower the dumbbells to the chest and press them up.",
                  "rest_seconds": 90,
                  "sets": [
                    { "reps": 12, "weight_kg": 8 },
                    { "count": 2, "reps": 8, "reps_max": 10, "weight_kg": 10 }
                  ]
                },
                { "name": "Push-ups", "rest_seconds": 60, "sets": [{ "count": 2, "to_failure": true }] }
              ]
            }
          ]
        },
        {
          "stages": [
            {
              "exercises": [
                {
                  "name": "Dumbbell row",
                  "hint": "Pull the elbow to the hip",
                  "per_side": true,
                  "rest_seconds": 90,
                  "sets": [{ "count": 3, "reps": 8, "reps_max": 12, "weight_kg": 10 }]
                },
                { "name": "Plank", "rest_seconds": 45, "sets": [{ "count": 3, "duration_seconds": 40 }] }
              ]
            }
          ]
        }
      ]
    },
    {
      "name": "Legs",
      "variants": [
        {
          "stages": [
            {
              "exercises": [
                { "name": "Squats", "rest_seconds": 60, "sets": [{ "count": 4, "reps": 12, "weight_kg": 8 }] },
                { "name": "Lunges", "per_side": true, "rest_seconds": 60, "sets": [{ "count": 3, "reps": 8 }] }
              ]
            }
          ]
        },
        {
          "short": true,
          "stages": [{ "exercises": [{ "name": "Squats", "sets": [{ "count": 2, "reps": 15 }] }] }]
        }
      ]
    }
  ]
}
```

The workouts go: Upper body A, Legs, Upper body B, Legs, Upper body A, and so on.

A morning routine is a program of one workout with one stage, without `total_workouts`. Full samples in English and in Russian are in `backend/app/program_samples/`; members pick them on the website.

## Bringing a program from an assistant

`POST /api/v1/programs/check` takes the answer of an assistant or the content of a file as it is, also with words around the JSON. It returns the program ready to look through, or what is wrong: no JSON, a cut-off answer (with the last exercise it holds), JSON that cannot be read, something that is not a program, or the list of mistakes. Nothing is stored until the member starts the program.

## Files of version 1

Files of the former formats, `lifebase.program` version 1 and `lifebase.practice` version 1, are still accepted and converted: the load of the first phase becomes the program, its length the length in workouts, and a practice becomes a program of one workout without an end. Their description is in the Git history of this page.
