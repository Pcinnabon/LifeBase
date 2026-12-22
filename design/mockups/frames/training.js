groupOf(19, "TRAIN.today", "", (p) => {
  const title = "Тренировки|Workouts";
  const body = () =>
    summary(
      "Силовая|Strength",
      "Сегодня · 14 июня|Today · June 14",
      "Неделя 3 · День A · 10 подходов|Week 3 · Day A · 10 sets",
    ) +
    go("Начать|Start", "T5") +
    task(
      "Зарядка|Morning routine",
      "5 / 12 мин|5 / 12 min",
      "TRAIN.practice",
      "ListChecks",
    ) +
    heading("Вне расписания|Not scheduled today") +
    panel(
      row("Растяжка|Stretching", "В среду|On Wednesday"),
      alt("Начать сегодня|Start today", "TRAIN.practice"),
    );
  p("", title, body);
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
  p("loading", title, () => h("cinema.loading"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "TRAIN.today"),
  );
});
groupOf(19, "T5", "TRAIN.today", (p) => {
  const title = "Силовая · A|Strength · A",
    week = { sub: "Неделя 3|Week 3" };
  // The whole session on one page: sets, warm-up, note. The timer stays at the bottom.
  const session = (done, status = "") => {
    const complete = done > 6;
    if (!complete) after = timerBar("01:12", "Отдых|Rest");
    const timed = (n, to) =>
      jump(
        j("set", t("Подход |Set ") + n, t("Старт · 00:45|Start · 00:45")),
        to,
      );
    return (
      status +
      j("progress", done, en) +
      j(
        "split",
        panel(
          row("Приседания|Squats", "3 × 10"),
          note("Держите спину прямо.|Keep your back straight."),
          ...[1, 2, 3].map((i) =>
            jump(
              j(
                i < 3 || complete ? "checked" : "set",
                t("Подход |Set ") + i,
                "10 × " + t("12 кг|12 kg"),
              ),
              "T5.complete",
            ),
          ),
        ),
        panel(
          row("Планка|Plank", "2 × 00:45"),
          timed(1, "TRAIN.timer.exercise"),
          timed(2, "TRAIN.timer.side"),
        ) +
          panel(
            row("Разминка|Warm-up", "2 / 2"),
            j("checked", t("Ходьба|Walk"), "2:00"),
            j("checked", t("Вращения плеч|Shoulder circles"), "1:00"),
          ),
      ) +
      field(
        "Заметка|Note",
        complete ? "Увеличить отдых|Take longer breaks" : "",
      ) +
      go("Завершить|Finish", complete ? "TRAIN.result" : "T5.finish")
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
  p(
    "offline",
    title,
    () =>
      session(
        7,
        notice(
          "Нет сети. 2 изменения сохранены на устройстве и отправятся сами.|Offline. 2 changes are saved on this device and will sync later.",
        ),
      ),
    "TRAIN.today",
    week,
  );
  p(
    "error",
    title,
    () =>
      session(
        7,
        notice(
          "2 изменения не отправлены. Они сохранены на устройстве.|2 changes were not sent. They are saved on this device.",
        ) + alt("Отправить ещё раз|Send again", "T5.complete"),
      ),
    "TRAIN.today",
    week,
  );
  p("complete", title, () => session(7), "TRAIN.today", week);
});
groupOf(19, "TRAIN.timer", "T5", (p) => {
  const back = "T5.complete";
  for (const [key, time, label, pct] of [
    ["", "01:12", "Отдых|Rest", 20],
    ["exercise", "00:35", "Планка|Plank", 22],
    ["paused", "01:12", "Пауза|Paused", 20],
    ["done", "00:00", "Готово|Done", 100],
    ["hint", "01:12", "Отдых|Rest", 20],
  ])
    p(key, label, () =>
      [
        key === "hint"
          ? notice(
              "Уведомления выключены. Сигнал прозвучит, только пока таймер открыт.|Notifications are off. The signal plays only while the timer is open.",
            )
          : "",
        j("clock", time, t(label), pct),
        pct === 100
          ? go("К подходам|Back to sets", back)
          : actions(
              key === "paused"
                ? go("Продолжить|Resume", "TRAIN.timer")
                : go("Пауза|Pause", "TRAIN.timer.paused"),
              alt("+ 30 с|+ 30 s", "TRAIN.timer"),
              alt("Стоп|Stop", back),
            ),
      ].join(""),
    );
  p(
    "side",
    "Планка|Plank",
    () =>
      j("clock", "00:30", t("Левая сторона · 1 / 2|Left side · 1 / 2"), 50) +
      note("Потом правая сторона и отдых.|Right side next, then rest.") +
      actions(
        go("Следующая сторона|Switch sides", "TRAIN.timer"),
        alt("Стоп|Stop", back),
      ),
  );
});
// The same session as T5. Only the number of sets and the short version differ.
groupOf(19, "TRAIN.practice", "TRAIN.today", (p) => {
  const set = (n, value, done = false, to = "") =>
    jump(j(done ? "checked" : "set", t("Подход |Set ") + n, t(value)), to);
  const exercise = (name, dose, facts, tip, ...sets) =>
    j("exercise", t(name), t(dose), facts.map(t), t(tip), sets.join(""));
  const session = (short) =>
    j("progress", short ? 2 : 3, en, short ? 4 : 8) +
    links(
      choice(
        "Полная · 12 мин/Короткая · 5 мин|Full · 12 min/Short · 5 min",
        +short,
      ),
      "TRAIN.practice",
      "TRAIN.practice.short",
    ) +
    j(
      "split",
      exercise(
        "Ходьба на месте|Marching in place",
        "02:00",
        [],
        "Колени выше, руки работают в такт.|Lift your knees and swing your arms.",
        set(1, "02:00", true),
      ) +
        exercise(
          "Наклоны в стороны|Side bends",
          short ? "1 × 10" : "3 × 10",
          ["На каждую сторону|Each side", "Отдых 00:30|Rest 00:30"],
          "Тянитесь вверх, а не вперёд.|Reach up, not forward.",
          set(1, "10 повторов|10 reps", true),
          short ? "" : set(2, "10 повторов|10 reps", true),
          short ? "" : set(3, "10 повторов|10 reps"),
        ),
      exercise(
        "Растяжка бёдер|Hip stretch",
        short ? "1 × 01:00" : "2 × 01:00",
        ["На каждую сторону|Each side", "Отдых 00:15|Rest 00:15"],
        "Без рывков, дышите ровно.|No jerking, keep breathing.",
        set(1, "Старт · 01:00|Start · 01:00", false, "TRAIN.timer.side"),
        short
          ? ""
          : set(2, "Старт · 01:00|Start · 01:00", false, "TRAIN.timer.side"),
      ) +
        exercise(
          "Спокойное дыхание|Calm breathing",
          short ? "01:00" : "2 × 01:30",
          ["Лёжа|Lying down"],
          "Вдох на 4 счёта, выдох на 6.|Breathe in for 4, out for 6.",
          set(1, short ? "Старт · 01:00|Start · 01:00" : "Старт · 01:30|Start · 01:30", false, "TRAIN.timer.exercise"),
          short
            ? ""
            : set(2, "Старт · 01:30|Start · 01:30", false, "TRAIN.timer.exercise"),
        ),
    ) +
    field("Заметка|Note") +
    go("Завершить|Finish", "TRAIN.today");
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
          go("Готово|Done", "TRAIN.today"),
          alt("Открыть заново|Reopen", "T5"),
          del("Удалить запись|Delete record", "TRAIN.result.delete"),
        ),
    );
  p(
    "delete",
    "Удаление|Delete record",
    () =>
      confirmAction(
        "Удалить запись?|Delete record?",
        "Подходы и заметка исчезнут.|Sets and note will be lost.",
        "Удалить|Delete",
        "TRAIN.today",
        "TRAIN.result",
      ),
    "TRAIN.result",
  );
});
