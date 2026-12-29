An example with the different features of the format:

```json
{
  "format": "lifebase.program",
  "version": 2,
  "name": "Home strength",
  "description": "Once every set reaches the upper number of reps, add 2 kg.",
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
                { "name": "Shoulder circles", "hint": "Forward, then back", "description": "Stand tall with your arms down. Draw big slow circles with your shoulders and keep your neck relaxed.", "sets": [{ "duration_seconds": 60 }] }
              ]
            },
            {
              "name": "Main part",
              "required": true,
              "exercises": [
                {
                  "name": "Dumbbell press",
                  "hint": "Shoulder blades on the bench",
                  "description": "Lie on the bench with your feet on the floor. Lower the dumbbells to your chest, elbows slightly out.",
                  "rest_seconds": 90,
                  "sets": [
                    { "reps": 12, "weight_kg": 8 },
                    { "reps": 10, "weight_kg": 10 },
                    { "reps": 8, "weight_kg": 12 }
                  ]
                },
                {
                  "name": "Dumbbell row",
                  "hint": "Pull the dumbbell to the hip, elbow close",
                  "description": "Put one hand and one knee on the bench, back straight. Pull the dumbbell up along the body and lower it slowly.",
                  "per_side": true,
                  "rest_seconds": 90,
                  "sets": [{ "count": 3, "reps": 8, "reps_max": 12, "weight_kg": 10 }]
                },
                {
                  "name": "Push-ups",
                  "hint": "Body straight, chest to the floor",
                  "description": "Hands a little wider than the shoulders, stomach tight. If it is too hard, do them from your knees.",
                  "rest_seconds": 60,
                  "sets": [{ "count": 2, "to_failure": true }]
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

The length of the fields in characters, spaces included. Keep to the first column: a long text doesn't fit on a phone's screen. The app refuses anything over the limit.

| Field | Better | Limit |
|---|---|---|
| `name` of the program | up to 30 | 100 |
| `description` of the program | up to 200 | 500 |
| `name` of a workout | up to 20 | 60 |
| `name` of a stage | up to 20 | 60 |
| `name` of an exercise | up to 40 | 100 |
| `hint` of an exercise | up to 60 | 100 |
| `description` of an exercise | 100–300 | 500 |

Rules:
- `description` of the program says when to add weight or reps. It is visible on the program's page.
- Names are ordinary words, for example "Main part". Don't write the letters of the variants, A, B, C: the app adds them itself.
- `total_workouts` is after how many workouts to update the program, from 1 to 200. For a daily routine without an end, leave this field out.
- `days_per_week` is from 1 to 7.
- `required: true` means that the stage counts. A workout counts once 70% of the sets of such stages are done. Always mark the main part `true`, a warm-up and a cool-down usually `false`. At least one stage has to be `true`.
- `sets` are the sets in order. Write equal sets as one entry with `count`, different ones separately. No more than 20 sets for an exercise in total.
- Every entry needs at least one of three: `reps` (repetitions; write a range of 8–12 as `reps` and `reps_max`), `duration_seconds` (time in seconds) or `to_failure: true` (to failure). Don't mix reps and time in one exercise.
- `weight_kg` is the weight in kilograms, more than zero. For a pair of dumbbells, write the weight of one. If there is no weight, for example in ordinary squats, leave the field out.
- `per_side: true` means that the reps or the time are for each side.
- `rest_seconds` is the rest after a set, up to 1800. If no rest is needed, leave the field out.
- Every exercise has two descriptions, a short one and a full one. Write both for each, warm-up, stretches and walking included.
- `hint` is the short one: in a few words, what to do or the main thing to remember during a set. It is always visible under the name in the list of exercises. Don't use it only to say "on each side": the app shows that itself when `per_side` is `true`.
- `description` of an exercise is the full one: how to do it and what to watch, in 1–3 sentences. It opens on a tap. Don't repeat the `hint` in it.
- If I ask for a short version for busy days, add a second variant with the field `"short": true`. I'll choose it myself.
- Don't add fields that aren't here.

Before you send it, check: the JSON is closed to the end, the fields are within the limits, every exercise has a `hint` and a `description`, every exercise can be done with my equipment, the time fits into my minutes.
