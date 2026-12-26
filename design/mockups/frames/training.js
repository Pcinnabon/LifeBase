groupOf(19, "TRAIN.today", "", (p) => {
  const title = "Тренировки|Workouts",
    date = "Сегодня · 14 июня|Today · June 14";
  const routine = (detail, to = "TRAIN.practice") =>
    task("Зарядка|Morning routine", detail, to, "ListChecks");
  const extra = (name, detail, to) =>
    heading("Вне расписания|Not scheduled today") +
    panel(row(name, detail), alt("Начать сегодня|Start today", to));
  const later = () => extra(
    "Растяжка|Stretching",
    "В среду|On Wednesday",
    "TRAIN.practice",
  );
  const waiting = () =>
    routine("12 мин, короткая 5 мин|12 min, short 5 min");
  const body = (count = 9) =>
    summary(
      "Силовая|Strength",
      date,
      `Верх А · ${count} из 12 · 10 подходов|Upper body A · ${count} of 12 · 10 sets`,
    ) +
    actions(
      go("Начать|Start", "T5.start.warm"),
      ghost("Другая тренировка|Another workout", "TRAIN.today.choose"),
    ) +
    waiting() +
    later();
  p("", title, () => body());
  p(
    "open",
    title,
    () =>
      summary(
        "Силовая|Strength",
        "Не завершена|In progress",
        "Сделано 6 из 10 подходов|6 of 10 sets done",
      ) +
      go("Продолжить|Continue", "T5") +
      waiting() +
      later(),
  );
  p(
    "done",
    title,
    () =>
      summary(
        "На сегодня всё|All done today",
        date,
        "Следующая «Силовая» в среду, 16 июня|Next Strength on Wednesday, June 16",
      ) +
      task(
        "Силовая|Strength",
        "7 из 10 · Зачтено|7 of 10 · Counted",
        "T5.record",
      ) +
      routine("8 из 8 · Зачтено|8 of 8 · Counted", "TRAIN.practice.record") +
      later(),
  );
  p(
    "rest",
    title,
    () =>
      summary(
        "День отдыха|Rest day",
        "Сегодня · 15 июня|Today · June 15",
        "Следующая «Силовая» завтра|Next Strength is tomorrow",
      ) +
      routine("8 из 8 · Зачтено|8 of 8 · Counted", "TRAIN.practice.record") +
      extra("Силовая|Strength", "В среду|On Wednesday", "T5"),
  );
  // Today's workout can be swapped. The rest of the program follows the chosen one.
  p(
    "choose",
    "Другая тренировка|Another workout",
    () =>
      sheet(
        "TRAIN.today",
        "Что сделать сегодня?|What to do today?",
        ...[
          ["Верх А|Upper body A", "По плану · 9 упражнений|As planned · 9 exercises"],
          ["Низ А|Lower body A", "5 упражнений|5 exercises"],
          ["Верх Б|Upper body B", "9 упражнений|9 exercises"],
          ["Низ Б|Lower body B", "5 упражнений|5 exercises"],
        ].map(([name, detail]) => line(name, detail, "T5.start.warm")),
        note("Дальше программа пойдёт от выбранной тренировки.|The program goes on from the one you choose."),
        ghost("Отмена|Cancel", "TRAIN.today"),
      ),
    "TRAIN.today",
  );
  // An offer to update the program. Without an answer the program simply goes on.
  const offer = (question, detail, yes, no, count) =>
    panel(
      heading(question),
      note(detail),
      actions(alt(yes, "PROG.ai.fix"), ghost(no, "TRAIN.today")),
    ) + body(count);
  p("break", title, () =>
    offer(
      "Перерыв 18 дней|18 days off",
      "Сделать «Силовую» легче для начала?|Make Strength easier to start with?",
      "Обновить с нейросетью|Update with an AI assistant",
      "Оставить как есть|Keep as it is",
    ),
  );
  p("over", title, () =>
    offer(
      "«Силовая» пройдена|Strength is finished",
      "12 тренировок позади. Пока программа идёт по второму кругу.|12 workouts done. The program is going round again.",
      "Составить продолжение|Build the next one",
      "Повторить ещё раз|Repeat it",
      1,
    ),
  );
  p(
    "expired",
    title,
    () =>
      notice(
        "Запись от 11 июня не отправлена: прошло больше 48 часов. Проверьте день в календаре.|The June 11 record was not sent: more than 48 hours passed. Check that day in the calendar.",
      ) +
      alt("Открыть 11 июня|Open June 11", "CAL.day").replace(
        "<button",
        '<button data-day="11"',
      ) +
      ghost("Закрыть|Dismiss", "TRAIN.today") +
      body(),
  );
  p(
    "miss",
    "Причина пропуска|Reason",
    () => {
      day = 13;
      return sheet(
        "CAL.day",
        "Зарядка · 13 июня|Morning routine · June 13",
        h("reasons", en, "CAL.day"),
        actions(
          alt("Занятие было, забыли отметить|Done, just not logged", "CAL.day"),
          ghost("Отмена|Cancel", "CAL.day"),
        ),
      );
    },
    "CAL.day",
  );
  p(
    "empty",
    title,
    () =>
      summary(
        "Первое занятие|First activity",
        "",
        "Начните с примера или составьте свой план.|Use a sample or build a plan.",
        "Lift",
      ) + go("Добавить занятие|Add activity", "PROG.new"),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "TRAIN.today"),
  );
});
// A session is one page: warm-up, exercises with their load, rest and tip, and a note.
// Programs and checklists share it. A record opened later only shows what was done.
const setRow = (n, value, done = false, to = "") =>
  jump(j(done ? "checked" : "set", t("Подход |Set ") + n, t(value)), to);
// Every stage is drawn by one rule. An exercise done in one go is a row, neighbours share
// a block. An exercise with several sets has a block of its own.
// A set is [load, done, where the box leads, where the timer starts].
const exercises = (...items) => {
  let out = "",
    rows = [];
  const flush = () => {
    if (rows.length) out += panel(...rows);
    rows = [];
  };
  for (const { name, dose, side, pause, hint = "", about = "", sets } of items) {
    if (sets.length === 1) {
      const [value, done, to = "", start = ""] = sets[0];
      rows.push(
        j(
          "single." + (done ? "done" : "open"),
          t(name),
          start && !done ? timed(value) : t(value),
          [side && eachSide, hint].filter(Boolean).map(t).join(" · "),
          about,
          done ? "" : start,
          t("Отметить|Mark"),
          to,
        ),
      );
      continue;
    }
    flush();
    out += j(
      "exercise",
      t(name),
      t(dose),
      [side && eachSide, pause && rest(pause)].filter(Boolean).map(t),
      t(hint),
      sets
        .map(([value, done, to, start], i) =>
          setRow(
            i + 1,
            start && !done ? "<em>" + timed(value) + "</em>" : value,
            done,
            start || to,
          ),
        )
        .join(""),
      about,
    );
  }
  flush();
  return out;
};
// A time that starts the timer: a small button with a play sign.
const timed = (time) => art.Play + time;
const eachSide = "На каждую сторону|Each side";
const rest = (time) => "Отдых " + time + "|Rest " + time;
// A record is deleted from its summary or from the history, never from an open session.
const sessionEnd = (record, words, finish, remove, reopen) =>
  record
    ? (words ? panel(heading("Заметка|Note"), note(words)) : "") +
      actions(
        alt("Открыть заново|Reopen", reopen),
        del("Удалить запись|Delete record", remove),
      )
    : field("Заметка|Note", words) + go("Завершить|Finish", finish);
const removeSession = (session, to = "CAL.day") =>
  confirmAction(
    "Удалить запись?|Delete record?",
    "Подходы и заметка исчезнут.|Sets and note will be lost.",
    "Удалить|Delete",
    to,
    session,
  );
groupOf(19, "T5", "TRAIN.today", (p) => {
  const title = "Силовая|Strength",
    place = "Верх А · 9 из 12|Upper body A · 9 of 12";
  const names = ["Разогрев|Warm-up", "Основная часть|Main part", "Заминка|Cool-down"],
    keys = ["warm", "", "cool"];
  const at = (key, i) => ["T5", key, keys[i]].filter(Boolean).join(".");
  // The timer stays at the bottom while sets are being marked.
  const stage = (key, i, done, { status = "", record = false } = {}) => {
    if (i === 1 && done > 0 && done < 7) after = timerBar("01:12", "Отдых|Rest");
    const next = [key ? "T5.warm" : "", key === "start" ? "T5" : "T5.complete", ""],
      to = record || key === "complete" ? "" : next[i],
      about = record ? "" : "T5.exercise",
      clock = record ? "" : "TRAIN.timer.exercise",
      warm = done > 0;
    // Sets of the main part are numbered through: the first "done" of them are ticked.
    const sets = (first, ...values) =>
      values.map((value, n) => [value, first + n < done, to]);
    const aside = note(
      names[i].split("|")[0] + " не влияет на зачёт.|This stage does not count.",
    );
    const content = [
      () =>
        aside +
        exercises(
          { name: "Ходьба|Walk", hint: "Постепенно быстрее|Speed up slowly", about, sets: [["02:00", warm, to, clock]] },
          {
            name: "Отжимания от стены|Wall push-ups",
            dose: "2 × 10",
            pause: "00:30",
            hint: "Тело прямое, как доска|Keep your body straight",
            about,
            sets: Array(2).fill(["10 повторов|10 reps", warm, to]),
          },
          { name: "Вращения плеч|Shoulder circles", hint: "Вперёд, потом назад|Forward, then back", about, sets: [["01:00", warm, to, clock]] },
        ),
      () =>
        j(
          "split",
          exercises(
            {
              name: "Жим гантелей|Dumbbell press",
              dose: "3 × 8–12",
              pause: "01:30",
              hint: "Лопатки прижаты к скамье|Shoulder blades on the bench",
              about,
              sets: sets(0, "12 × 8 кг|12 × 8 kg", "10 × 10 кг|10 × 10 kg", "8 × 12 кг|8 × 12 kg"),
            },
            {
              name: "Тяга гантели|Dumbbell row",
              dose: "3 × 12",
              side: true,
              pause: "01:30",
              hint: "Локоть идёт вдоль корпуса|Keep the elbow close",
              about,
              sets: sets(3, ...Array(3).fill("12 × 10 кг|12 × 10 kg")),
            },
          ),
          exercises(
            {
              name: "Отжимания|Push-ups",
              dose: "2 подхода|2 sets",
              pause: "01:00",
              hint: "Живот напряжён|Brace your core",
              about,
              sets: sets(6, "До отказа|To failure", "До отказа|To failure"),
            },
            {
              name: "Боковая планка|Side plank",
              dose: "2 × 00:45",
              side: true,
              pause: "01:00",
              hint: "Локоть под плечом|Elbow under the shoulder",
              about,
              sets: Array(2).fill(["00:45", false, "", record ? "" : "TRAIN.timer.prepare"]),
            },
          ),
        ),
      () =>
        aside +
        exercises(
          { name: "Растяжка груди|Chest stretch", side: true, about, sets: [["00:30", record, to, clock]] },
          { name: "Спокойное дыхание|Calm breathing", hint: "Выдох длиннее вдоха|Breathe out longer", about, sets: [["01:00", record, to, clock]] },
        ),
    ][i];
    return (
      status +
      progress(done, en, 10, record) +
      content() +
      (record || i === 2
        ? sessionEnd(
            record,
            done > 6 ? "Увеличить отдых|Take longer breaks" : "",
            done > 6 ? "TRAIN.result" : "T5.finish",
            "T5.record.delete",
            "T5.complete",
          )
        : actions(go("Далее|Next", at(key, i + 1))))
    );
  };
  // Stages are tabs. Next leads through them, Finish stands on the last one.
  // A workout of one stage has no tabs.
  const session = (key, done, options = {}, previous = "TRAIN.today", sub = place) =>
    keys.forEach((_, i) =>
      p(at(key, i).slice(3), title, () => stage(key, i, done, options), previous, {
        sub,
        stages: () => [
          names.map((name, n) => [
            t(name),
            at(key, n),
            (options.record ? n !== 1 : n === 0 && done > 0) ? art.Check : undefined,
          ]),
          i,
        ],
      }),
    );
  session("", 6);
  session("start", 0);
  // The description of an exercise. Its load is changed right here, for this and later workouts.
  const about = (picture) =>
    sheet(
      "T5",
      "Жим гантелей|Dumbbell press",
      picture ? j("picture", t("Жим гантелей|Dumbbell press")) : "",
      note(
        "Лягте на скамью, поставьте стопы на пол и сведите лопатки. Опускайте гантели до груди, локти чуть в стороны. Выжимайте вверх без рывка.|Lie on the bench with your feet on the floor and pull your shoulder blades together. Lower the dumbbells to your chest, elbows slightly out. Press up without jerking.",
      ),
      row("Подход 1|Set 1", "12 × 8 кг|12 × 8 kg"),
      row("Подход 2|Set 2", "10 × 10 кг|10 × 10 kg"),
      row("Подход 3|Set 3", "8 × 12 кг|8 × 12 kg"),
      alt("Изменить упражнение|Edit exercise", "PROG.edit.load"),
      ghost("Закрыть|Close", "T5"),
    );
  p("exercise", title, () => about(false), "T5");
  p(
    "finish",
    "Завершение|Finish session",
    () =>
      ask(
        "T5.cool",
        "Завершить занятие?|Finish the session?",
        "Сделано 6 из 10 подходов. Для зачёта нужен ещё один, иначе «Верх» повторится.|6 of 10 sets done. One more counts the session, otherwise Upper body repeats.",
        go("Продолжить|Resume", "T5"),
        alt("Завершить сейчас|Finish now", "TRAIN.result.partial"),
      ),
    "T5.cool",
  );
  session("complete", 7);
  session("record", 7, { record: true }, "CAL.day", "Верх А · 14 июня|Upper body A · June 14");
  p("record.delete", "Удаление|Delete record", () => removeSession("T5.record"), "T5.record");
  const trouble = (key, status) =>
    p(key, title, () => stage("complete", 1, 7, { status: status() }), "TRAIN.today", {
      sub: place,
      stages: journeys.find((s) => s.id === "T5.complete").stages,
    });
  trouble("offline", () =>
    offline("2 изменения отправятся сами|2 changes will sync later", ""),
  );
  trouble(
    "error",
    () =>
      notice(
        "2 изменения не отправлены. Они сохранены на устройстве.|2 changes were not sent. They are saved on this device.",
      ) + alt("Отправить ещё раз|Send again", "T5.complete"),
  );
  // After Stage 11: a moving picture of an exercise. The website leaves it out until then.
  p("exercise.picture", title, () => about(true), "T5");
});
groupOf(19, "TRAIN.timer", "T5", (p) => {
  const back = "T5.complete";
  for (const [key, time, label, pct] of [
    ["", "01:12", "Отдых|Rest", 20],
    ["prepare", "00:05", "Приготовьтесь|Get ready", 50],
    ["exercise", "00:35", "Планка|Plank", 22],
    ["paused", "01:12", "Пауза|Paused", 20],
    ["done", "00:00", "Отдых закончился|Rest is over", 100],
    ["hint", "01:12", "Отдых|Rest", 20],
  ])
    p(key, label, () =>
      [
        key === "hint"
          ? notice(
              "Уведомления выключены. Сигнал прозвучит, только пока таймер открыт.|Notifications are off. The signal plays only while the timer is open.",
            ) + alt("Включить уведомления|Turn on notifications", "TRAIN.timer")
          : "",
        j(
          "clock",
          time,
          t(
            {
              prepare: "Боковая планка|Side plank",
              done: "Пора делать следующий подход|Time for the next set",
            }[key] ?? label,
          ),
          pct,
        ),
        pct === 100
          ? go("К подходам|Back to sets", back)
          : key === "prepare"
            ? actions(
                go("Начать сразу|Start now", "TRAIN.timer.side"),
                alt("Стоп|Stop", back),
              )
            : actions(
              key === "paused"
                ? go("Продолжить|Resume", "TRAIN.timer")
                : go("Пауза|Pause", "TRAIN.timer.paused"),
              // Only a rest can be made longer.
              key === "exercise" ? "" : alt("+ 30 с|+ 30 s", "TRAIN.timer"),
              alt("Стоп|Stop", back),
            ),
      ].join(""),
    );
  p(
    "side",
    "Боковая планка|Side plank",
    () =>
      j("clock", "00:30", t("Левая сторона · 1 / 2|Left side · 1 / 2"), 50) +
      note("Потом правая сторона и отдых.|Right side next, then rest.") +
      actions(
        go("Следующая сторона|Switch sides", "TRAIN.timer"),
        alt("Стоп|Stop", back),
      ),
  );
});
// The same page as T5. Only the number of sets and the short version differ.
groupOf(19, "TRAIN.practice", "TRAIN.today", (p) => {
  const session = (short, record = 0) => {
    const total = short ? 4 : 8;
    const all = record === 8,
      about = record ? "" : "TRAIN.practice.exercise";
    const clock = (id) => (record ? "" : "TRAIN.timer." + id);
    const times = (n, ...set) => Array(short ? 1 : n).fill(set);
    const moves = () => [
      { name: "Ходьба на месте|Marching in place", hint: "Колени выше|Knees up", about, sets: [["02:00", true]] },
      {
        name: "Наклоны в стороны|Side bends",
        dose: "3 × 10",
        side: true,
        pause: "00:30",
        hint: "Тянитесь вверх, а не вперёд|Reach up, not forward",
        about,
        sets: times(3, "10 повторов|10 reps", true).map((set, i) => (i === 2 && !record ? [set[0], false] : set)),
      },
      {
        name: "Растяжка бёдер|Hip stretch",
        dose: "2 × 01:00",
        side: true,
        pause: "00:15",
        hint: "Без рывков|No jerking",
        about,
        sets: times(2, "01:00", all, "", clock("side")),
      },
      {
        name: "Спокойное дыхание|Calm breathing",
        dose: "2 × 01:30",
        hint: "Вдох на 4 счёта, выдох на 6|In for 4, out for 6",
        about,
        sets: times(2, short ? "01:00" : "01:30", all, "", clock("exercise")),
      },
    ];
    return (
      progress(record || (short ? 2 : 3), en, total, !!record) +
      (record
        ? ""
        : links(
            choice(
              "Полная · 12 мин/Короткая · 5 мин|Full · 12 min/Short · 5 min",
              +short,
            ),
            "TRAIN.practice",
            "TRAIN.practice.short",
          )) +
      (short ? exercises(...moves()) : j("split", exercises(...moves().slice(0, 2)), exercises(...moves().slice(2)))) +
      sessionEnd(
        record,
        all ? "Легко, добавить подход|Easy, add a set" : "",
        "TRAIN.practice.finish",
        "TRAIN.practice.record.delete",
        "TRAIN.practice",
      )
    );
  };
  const title = "Зарядка|Morning routine",
    every = { sub: "Каждый день|Every day" };
  p("", title, () => session(false), "TRAIN.today", every);
  p(
    "short",
    title,
    () => {
      after = timerBar("00:21", "Отдых|Rest", "TRAIN.timer", 30);
      return session(true);
    },
    "TRAIN.today",
    every,
  );
  p(
    "exercise",
    title,
    () =>
      sheet(
        "TRAIN.practice",
        "Наклоны в стороны|Side bends",
        note(
          "Встаньте прямо, ноги на ширине плеч. Поднимите руку и тянитесь вверх и в сторону, таз остаётся на месте.|Stand tall with your feet shoulder-width apart. Raise an arm and reach up and to the side, hips still.",
        ),
        row("Подходы|Sets", "3 × 10"),
        row("Отдых|Rest", "00:30"),
        alt("Изменить упражнение|Edit exercise", "PROG.practice.item"),
        ghost("Закрыть|Close", "TRAIN.practice"),
      ),
    "TRAIN.practice",
  );
  p(
    "finish",
    "Завершение|Finish session",
    () =>
      ask(
        "TRAIN.practice",
        "Завершить занятие?|Finish the session?",
        "Сделано 3 из 8 подходов. Для зачёта нужно ещё 3, иначе серия начнётся заново.|3 of 8 sets done. 3 more count the day, otherwise the streak starts over.",
        go("Продолжить|Resume", "TRAIN.practice"),
        alt("Завершить сейчас|Finish now", "TRAIN.today"),
      ),
    "TRAIN.practice",
  );
  p("record", title, () => session(false, 8), "CAL.day", {
    sub: "12 июня|June 12",
  });
  p("record.partial", title, () => session(false, 4), "CAL.day", {
    sub: "4 июня|June 4",
  });
  p(
    "record.delete",
    "Удаление|Delete record",
    () => removeSession("TRAIN.practice.record"),
    "TRAIN.practice.record",
  );
});
groupOf(19, "TRAIN.result", "TRAIN.today", (p) => {
  for (const [key, score, detail, image] of [
    [
      "",
      "Засчитано|Counted",
      "7 из 10 подходов. Дальше «Низ».|7 of 10 sets. Lower body is next.",
      "Trophy",
    ],
    [
      "partial",
      "6 из 10|6 of 10",
      "Для зачёта нужно 7 подходов. «Верх» повторится.|7 sets are needed to count. Upper body repeats.",
      "Lift",
    ],
  ])
    p(
      key,
      "Итог занятия|Session summary",
      () =>
        summary(score, "14 июня|June 14", detail, image) +
        actions(
          go("Готово|Done", key ? "TRAIN.today" : "TRAIN.today.done"),
          alt("Открыть заново|Reopen", "T5"),
          del("Удалить запись|Delete record", "TRAIN.result.delete"),
        ),
    );
  // The last workout of the program.
  p("last", "Итог занятия|Session summary", () =>
    summary(
      "12 из 12|12 of 12",
      "Программа пройдена|Program finished",
      "Нейросеть составит продолжение по вашим итогам.|An AI assistant can build the next one from your results.",
      "Trophy",
    ) +
    actions(
      go("Составить продолжение|Build the next one", "PROG.ai.fix"),
      alt("Повторить программу|Repeat the program", "TRAIN.today.done"),
      ghost("Решу позже|Decide later", "TRAIN.today.over"),
    ),
  );
  p(
    "delete",
    "Удаление|Delete record",
    () => removeSession("TRAIN.result", "TRAIN.today"),
    "TRAIN.result",
  );
});
