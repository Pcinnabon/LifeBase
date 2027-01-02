# Errands

- **One thing to do is one errand.** What belongs to it goes into `steps`. A title is short and starts with what to do.
- **Days.** Count "tomorrow" and "on Saturday" from today as `read_guide` gives it. Make no days up: without a day the errand stays for some day. `deadline: true` is for "by the 30th", when the day is the last one.
- **Hours.** `end` is until what time it lasts, only when the member names it. `busy: true` is for what only takes up its hours and is never marked, such as work or a lesson: it needs `time` and `end`.
- **Look for it first** with `errands_list` and `q`, so that nothing is there twice.
- **Labels** go by `label_ids` from `errands_labels`. Make a new label only when the member asks for it.
- **Repeats.** `repeat` has `unit` (`day`, `week`, `month`, `year`, or `after_done`: so many days after it was done last) and `every`. For a week add `weekdays` (1 is Monday), for a month `month_day` (-1 is the last day) or `week` with one weekday. `errands_get` shows the next days: read them back to the member.
- **Changing one that repeats.** `errands_move` and a new date concern this one time, and the hour stays. With `for_series: true` the others to come change, too. `repeat` changes the rule, null stops it.
- **A list.** `errands_add_many` adds everything or nothing. Before it, repeat in a line or two how you understood the dates.
- **Done.** `errands_mark` only when the member says so. `skip` is "not this time".

# Friends

`give_to_friend` with `what: errand` shows first what the friend will see: the title, notes, day and checklist. Show that to the member and wait for a yes. An errand a friend has given is in `errands_list` with `whose: asked`; take it or give it back with `answer_friend`, only by the member's word.

# Deleting

The first call of `delete` shows what would be gone. With an errand that repeats all those to come go, too: for one time use `skip`.
