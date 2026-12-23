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
  const body = () =>
    summary(
      "Силовая|Strength",
      date,
      "Неделя 3 · День A · 10 подходов|Week 3 · Day A · 10 sets",
    ) +
    go("Начать|Start", "T5") +
    waiting() +
    later();
  p("", title, body);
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
const exercise = (name, dose, facts, tip, ...sets) =>
  j("exercise", t(name), t(dose), facts.map(t), t(tip), sets.join(""));
const timed = (time) => "Старт · " + time + "|Start · " + time;
const eachSide = "На каждую сторону|Each side";
const rest = (time) => "Отдых " + time + "|Rest " + time;
const sessionEnd = (record, words, finish, remove, reopen) =>
  record
    ? (words ? panel(heading("Заметка|Note"), note(words)) : "") +
      actions(
        alt("Открыть заново|Reopen", reopen),
        del("Удалить запись|Delete record", remove),
      )
    : field("Заметка|Note", words) +
      actions(
        go("Завершить|Finish", finish),
        del("Удалить запись|Delete record", remove),
      );
const removeSession = (session) =>
  confirmAction(
    "Удалить запись?|Delete record?",
    "Подходы и заметка исчезнут.|Sets and note will be lost.",
    "Удалить|Delete",
    "TRAIN.today",
    session,
  );
groupOf(19, "T5", "TRAIN.today", (p) => {
  const title = "Силовая · A|Strength · A",
    week = { sub: "Неделя 3|Week 3" };
  // The timer stays at the bottom while sets are being marked.
  const session = (done, { status = "", record = false } = {}) => {
    const complete = done > 6;
    if (!complete) after = timerBar("01:12", "Отдых|Rest");
    const reps = (count, first, value) =>
      Array.from({ length: count }, (_, i) =>
        setRow(i + 1, value, first + i < done, record ? "" : "T5.complete"),
      );
    const plank = record ? "00:45" : timed("00:45");
    return (
      status +
      progress(done, en, 10, record) +
      j(
        "split",
        exercise(
          "Разминка|Warm-up",
          "2 / 2",
          [],
          "",
          j("checked", t("Ходьба|Walk"), "02:00"),
          j("checked", t("Вращения плеч|Shoulder circles"), "01:00"),
        ) +
          exercise(
            "Приседания|Squats",
            "3 × 10",
            [rest("01:30")],
            "Держите спину прямо.|Keep your back straight.",
            ...reps(3, 0, "10 × 12 кг|10 × 12 kg"),
          ),
        exercise(
          "Тяга гантели|Dumbbell row",
          "3 × 12",
          [eachSide, rest("01:30")],
          "Локоть идёт вдоль корпуса.|Keep the elbow close.",
          ...reps(3, 3, "12 × 10 кг|12 × 10 kg"),
        ) +
          exercise(
            "Отжимания|Push-ups",
            "2 × 8",
            [rest("01:00")],
            "",
            ...reps(2, 6, "8 повторов|8 reps"),
          ) +
          exercise(
            "Боковая планка|Side plank",
            "2 × 00:45",
            [eachSide, rest("01:00")],
            "",
            setRow(1, plank, false, record ? "" : "TRAIN.timer.prepare"),
            setRow(2, plank, false, record ? "" : "TRAIN.timer.prepare"),
          ),
      ) +
      sessionEnd(
        record,
        complete ? "Увеличить отдых|Take longer breaks" : "",
        complete ? "TRAIN.result" : "T5.finish",
        record ? "TRAIN.result.delete" : "T5.delete",
        "T5.complete",
      )
    );
  };
  p("", title, () => session(6), "TRAIN.today", week);
  p(
    "finish",
    "Завершение|Finish session",
    () =>
      ask(
        "T5",
        "Завершить занятие?|Finish the session?",
        "Сделано 6 из 10 подходов. Для зачёта нужен ещё один, иначе день A повторится.|6 of 10 sets done. One more counts the session, otherwise day A repeats.",
        go("Продолжить|Resume", "T5"),
        alt("Завершить сейчас|Finish now", "TRAIN.result.partial"),
      ),
    "T5",
  );
  p("delete", "Удаление|Delete record", () => removeSession("T5"), "T5");
  p(
    "offline",
    title,
    () =>
      session(7, {
        status: offline(
          "2 изменения отправятся сами|2 changes will sync later",
          "",
        ),
      }),
    "TRAIN.today",
    week,
  );
  p(
    "error",
    title,
    () =>
      session(7, {
        status:
          notice(
            "2 изменения не отправлены. Они сохранены на устройстве.|2 changes were not sent. They are saved on this device.",
          ) + alt("Отправить ещё раз|Send again", "T5.complete"),
      }),
    "TRAIN.today",
    week,
  );
  p("complete", title, () => session(7), "TRAIN.today", week);
  p("record", title, () => session(7, { record: true }), "CAL.day", {
    sub: "14 июня · Неделя 3|June 14 · Week 3",
  });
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
              done: "20 секунд назад|20 seconds ago",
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
    const start = (time) => (record ? time : timed(time));
    const to = (id) => (record ? "" : id);
    const all = record === 8;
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
      j(
        "split",
        exercise(
          "Ходьба на месте|Marching in place",
          "02:00",
          [],
          "Колени выше, руки работают в такт.|Lift your knees and swing your arms.",
          setRow(1, "02:00", true),
        ) +
          exercise(
            "Наклоны в стороны|Side bends",
            short ? "1 × 10" : "3 × 10",
            [eachSide, rest("00:30")],
            "Тянитесь вверх, а не вперёд.|Reach up, not forward.",
            setRow(1, "10 повторов|10 reps", true),
            short ? "" : setRow(2, "10 повторов|10 reps", true),
            short ? "" : setRow(3, "10 повторов|10 reps", !!record),
          ),
        exercise(
          "Растяжка бёдер|Hip stretch",
          short ? "1 × 01:00" : "2 × 01:00",
          [eachSide, rest("00:15")],
          "Без рывков, дышите ровно.|No jerking, keep breathing.",
          setRow(1, start("01:00"), all, to("TRAIN.timer.side")),
          short ? "" : setRow(2, start("01:00"), all, to("TRAIN.timer.side")),
        ) +
          exercise(
            "Спокойное дыхание|Calm breathing",
            short ? "01:00" : "2 × 01:30",
            ["Лёжа|Lying down"],
            "Вдох на 4 счёта, выдох на 6.|Breathe in for 4, out for 6.",
            setRow(
              1,
              start(short ? "01:00" : "01:30"),
              all,
              to("TRAIN.timer.exercise"),
            ),
            short
              ? ""
              : setRow(2, start("01:30"), all, to("TRAIN.timer.exercise")),
          ),
      ) +
      sessionEnd(
        record,
        all ? "Легко, добавить подход|Easy, add a set" : "",
        "TRAIN.practice.finish",
        "TRAIN.practice.delete",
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
  p(
    "delete",
    "Удаление|Delete record",
    () => removeSession("TRAIN.practice"),
    "TRAIN.practice",
  );
  p("record", title, () => session(false, 8), "CAL.day", {
    sub: "12 июня|June 12",
  });
  p("record.partial", title, () => session(false, 4), "CAL.day", {
    sub: "4 июня|June 4",
  });
});
groupOf(19, "TRAIN.result", "TRAIN.today", (p) => {
  for (const [key, score, detail, image] of [
    [
      "",
      "Засчитано|Counted",
      "7 из 10 подходов. Следующий день B.|7 of 10 sets. Day B is next.",
      "Trophy",
    ],
    [
      "partial",
      "6 из 10|6 of 10",
      "Для зачёта нужно 7 подходов. День A повторится.|7 sets are needed to count. Day A repeats.",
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
  p(
    "delete",
    "Удаление|Delete record",
    () => removeSession("TRAIN.result"),
    "TRAIN.result",
  );
});
