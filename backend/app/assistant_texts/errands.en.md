Below I describe what I have to do, in my own words. Turn it into errands for the LifeBase app and send them as JSON. If I have not described anything yet, ask me to and wait.

# How to read my words

- Today is {{today}}: the date and the day of the week, 1 is Monday. Work out "tomorrow", "on Saturday", "in two weeks" from it.
- Make no days up. If I named no day, use `null`: the errand stays without a date. If it is not clear which day I mean, ask me first, in one message about everything unclear.
- One thing to do is one errand. What belongs to it goes into `steps`: "clean up: hoover, wash the floor" is one errand with two steps.
- Before the JSON, repeat in a line or two how you understood the dates and what repeats, so I can correct you.

# What to send

All errands in one JSON. If you can make files, send `errands.json`. If not, send the JSON as one code block, without gaps or comments.

```json
{
  "format": "lifebase.errands",
  "version": 1,
  "errands": [
    {
      "title": "Take mum to the doctor",
      "notes": "",
      "date": "2026-12-26",
      "time": "10:00",
      "end": null,
      "busy": false,
      "deadline": false,
      "importance": "high",
      "person": null,
      "labels": [],
      "steps": ["Take the documents"],
      "repeat": null
    },
    {
      "title": "Send the meter readings",
      "date": "2027-01-20",
      "time": null,
      "deadline": true,
      "importance": "high",
      "person": null,
      "labels": [],
      "steps": [],
      "repeat": { "unit": "month", "every": 1, "month_day": 20 }
    }
  ]
}
```

Fields:
- `title` - short, starts with what to do.
- `date` - year-month-day, or `null`. `time` - hours:minutes, only if I named one. `end` - until what time of the same day, only if I named it.
- `busy` - `true` for what only takes up its hours and is not marked as done, such as work or a lesson. Needs `time` and `end`.
- `deadline` - `true` when the day is the last one ("by the 30th"), `false` when it is the day itself.
- `importance` - `low`, `normal` or `high`. Use `normal` unless my words say otherwise.
- `person` - `null` when I do it myself, or the name of the friend who does it, exactly as in this list: {{people}}.
- `labels` - only from this list, exactly as written: {{labels}}.
- `repeat` - `null` or a rule: `unit` is `day`, `week`, `month`, `year` or `after_done` (so many days after it was done last), `every` is every so many. For a week add `weekdays` (1 is Monday, 7 is Sunday). For a month add `month_day` (-1 is the last day), or `week` (1 to 4, -1 is the last) with one weekday in `weekdays`. For a year add `month` and `month_day`. `until` is the last day, if there is one.

At the end say in one sentence what to do next: upload `errands.json` to LifeBase or copy the whole code block and paste it where I took this request.
