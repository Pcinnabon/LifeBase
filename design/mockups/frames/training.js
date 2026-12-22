groupOf(19, "TRAIN.today", "", (p) => {
  p(
    "",
    "Тренировки|Workouts",
    () =>
      summary(
        "Силовая|Strength",
        "Сегодня · 14 июня|Today · June 14",
        "Неделя 3 · День A · 10 подходов|Week 3 · Day A · 10 sets",
      ) +
      go("Начать|Start", "T5.warmup") +
      task(
        "Зарядка|Morning routine",
        "5 / 12 мин|5 / 12 min",
        "TRAIN.practice",
        "ListChecks",
      ) +
      task("Мои занятия|My activities", "2", "PROG.list", "Library") +
      task("Календарь|Calendar", "Июнь|June", "CAL.day", "CalendarDays") +
      task("Статистика|Statistics", "Месяц|Month", "CAL.stats", "ChartColumn") +
      alt("Изменить порядок|Change order", "HOME.order"),
  );
  p(
    "extra",
    "Вне расписания|Extra session",
    () =>
      summary(
        "День B|Day B",
        "Силовая|Strength",
        "Следующее занятие по плану в среду.|Next scheduled session on Wednesday.",
      ) +
      actions(
        go("Начать сегодня|Start today", "T5.warmup"),
        alt("Не сейчас|Not now", "TRAIN.today"),
      ),
    "TRAIN.today",
  );
  p(
    "miss",
    "Пропуск|Missed day",
    () =>
      summary(
        "13 июня|June 13",
        "Зарядка|Morning routine",
        "Отметьте причину или выполненное занятие.|Log a reason or a completed session.",
      ) +
      choice(
        "Нет времени/Болею/Нет желания/День отдыха|Busy/Sick/Not feeling it/Rest day",
        0,
      ) +
      actions(
        go("Сохранить|Save", "CAL.day"),
        alt("Всё выполнено|Mark complete", "TRAIN.result.routine"),
      ),
    "CAL.day.missed",
  );
  p(
    "empty",
    "Тренировки|Workouts",
    () =>
      summary(
        "Первое занятие|First activity",
        "",
        "Начните с примера или составьте свой план.|Use a sample or build a plan.",
      ) + go("Добавить занятие|Add activity", "PROG.new"),
  );
  p("loading", "Тренировки|Workouts", () => h("cinema.loading"));
  p("error", "Тренировки|Workouts", () =>
    retry("Проверьте подключение.|Check your connection.", "TRAIN.today"),
  );
});
groupOf(19, "T5", "TRAIN.today", (p) => {
  const sets = (n = 2) =>
    panel(
      row("Приседания|Squats", "3 × 10"),
      note("Держите спину прямо.|Keep your back straight."),
      ...[1, 2, 3].map((i) =>
        jump(
          j(
            i <= n ? "checked" : "set",
            t("Подход |Set ") + i,
            "10 × " + t("12 кг|12 kg"),
          ),
          "TRAIN.timer",
        ),
      ),
    );
  p(
    "warmup",
    "Разминка|Warm-up",
    () =>
      summary(
        "День A|Day A",
        "Силовая|Strength",
        "Неделя 3 · 5 минут|Week 3 · 5 min",
      ) +
      panel(
        j("checked", t("Ходьба|Walk"), "2:00"),
        j("set", t("Вращения плеч|Shoulder circles"), "1:00"),
      ) +
      actions(
        go("К упражнениям|Start sets", "T5"),
        alt("Пропустить|Skip", "T5"),
      ),
  );
  p(
    "",
    "Силовая · A|Strength · A",
    () =>
      j("progress", 6, en) +
      sets() +
      task("Планка|Plank", "2 × 00:45", "TRAIN.timer.exercise", "Timer") +
      actions(
        go("Отдых · 01:30|Rest · 01:30", "TRAIN.timer"),
        alt("Заметка|Note", "T5.note"),
        alt("Завершить|Finish", "T5.finish"),
      ),
  );
  p(
    "note",
    "Заметка|Session note",
    () =>
      field(
        "Как прошло занятие?|How did it go?",
        "Увеличить отдых|Take longer breaks",
      ) + go("Сохранить|Save", "T5"),
    "T5",
  );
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
    "Силовая · A|Strength · A",
    () =>
      DS.notice(
        t("Без сети · 2 изменения на устройстве|Offline · 2 changes on device"),
      ) +
      j("progress", 7, en) +
      sets(3) +
      go("Завершить|Finish", "PWA.sync"),
  );
  p(
    "complete",
    "Силовая · A|Strength · A",
    () =>
      j("progress", 7, en) + sets(3) + go("Завершить|Finish", "TRAIN.result"),
  );
});
groupOf(19, "TRAIN.timer", "T5", (p) => {
  for (const [key, time, label, n] of [
    ["", "01:12", "Отдых|Rest", 20],
    ["exercise", "00:35", "Планка|Plank", 22],
    ["paused", "01:12", "Пауза|Paused", 20],
    ["done", "00:00", "Готово|Done", 100],
  ])
    p(
      key,
      label,
      () =>
        j("clock", time, t(label), n) +
        (n === 100
          ? go("К подходам|Back to sets", "T5.complete")
          : actions(
              go(
                key === "paused" ? "Продолжить|Resume" : "Пауза|Pause",
                key === "paused" ? "TRAIN.timer" : "TRAIN.timer.paused",
              ),
              alt("+ 30 с|+ 30 s", "TRAIN.timer.more"),
              alt("Стоп|Stop", "T5.complete"),
            )),
    );
  p(
    "side",
    "На каждую сторону|Both sides",
    () =>
      j("clock", "00:30", t("Левая · 1 / 2|Left · 1 / 2"), 50) +
      go("Следующая сторона|Switch sides", "TRAIN.timer.right"),
  );
  p(
    "right",
    "На каждую сторону|Both sides",
    () =>
      j("clock", "00:30", t("Правая · 2 / 2|Right · 2 / 2"), 50) +
      note(
        "После сигнала подход отметится и начнётся отдых.|The set is logged and rest starts after the signal.",
      ) +
      go("К отдыху|Rest", "TRAIN.timer"),
  );
  p(
    "return",
    "Силовая|Strength",
    () =>
      DS.notice(t("Отдых закончился 18 с назад|Rest ended 18 s ago")) +
      go("К подходам|Continue", "T5.complete"),
  );
  p(
    "more",
    "Отдых|Rest",
    () =>
      j("clock", "01:42", t("Отдых|Rest"), 17) +
      go("Завершить|Finish", "T5.complete"),
  );
});
groupOf(19, "TRAIN.practice", "TRAIN.today", (p) => {
  p(
    "timer",
    "Растяжка|Stretch",
    () =>
      j("clock", "02:45", t("Растяжка|Stretch"), 8) +
      note(
        "После сигнала пункт отметится автоматически.|This item is checked automatically after the signal.",
      ) +
      go("Стоп|Stop", "TRAIN.practice.short"),
    "TRAIN.practice.short",
  );
  p(
    "",
    "Зарядка|Morning routine",
    () =>
      summary(
        "Зарядка|Morning routine",
        "Сегодня|Today",
        "Выберите вариант на сегодня.|Choose today’s version.",
      ) +
      actions(
        go("Полная · 12 мин|Full · 12 min", "TRAIN.practice.full"),
        alt("Короткая · 5 мин|Short · 5 min", "TRAIN.practice.short"),
      ),
  );
  for (const short of [true, false])
    p(
      short ? "short" : "full",
      short ? "Короткая зарядка|Short routine" : "Полная зарядка|Full routine",
      () =>
        panel(
          j("checked", t("Ходьба|Walk"), "02:00"),
          jump(
            j("set", t("Растяжка|Stretch"), t("Старт · 03:00|Start · 03:00")),
            "TRAIN.practice.timer",
          ),
          short ? "" : j("set", t("Дыхание|Breathing"), "07:00"),
        ) + go("Завершить|Finish", "TRAIN.result.routine"),
      "TRAIN.practice",
    );
});
groupOf(19, "TRAIN.result", "TRAIN.today", (p) => {
  for (const [key, score, detail] of [
    ["", "7 / 10", "Зачтено · Следующий день B|Counted · Day B is next"],
    [
      "partial",
      "6 / 10",
      "Меньше 70% · Повторим день A|Below 70% · Repeat day A",
    ],
    [
      "routine",
      "2 / 2",
      "Зарядка · 5 дней подряд|Morning routine · 5 day streak",
    ],
    [
      "midnight",
      "6 / 10",
      "День закончился. Сохранены отмеченные подходы.|Day ended. Checked sets saved.",
    ],
  ])
    p(
      key,
      "Итог занятия|Session summary",
      () =>
        summary(
          score,
          "14 июня|June 14",
          detail,
          key === "partial" ? "Lift" : "CircleCheck",
        ) +
        actions(
          go("Готово|Done", "TRAIN.today"),
          alt(
            "Открыть заново|Reopen",
            key === "routine" ? "TRAIN.practice.short" : "T5",
          ),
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
