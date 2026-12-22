groupOf(21, "CAL.day", "TRAIN.today", (p) => {
  p(
    "",
    "Календарь|Calendar",
    () =>
      panel(
        j(
          "period",
          t(innerWidth < 960 ? "14–20 июня|June 14–20" : "Июнь 2027|June 2027"),
          t("Раньше|Earlier"),
          t("Позже|Later"),
        ),
        innerWidth < 960
          ? j("week", en)
          : j("calendar", t("Пн Вт Ср Чт Пт Сб Вс|Mo Tu We Th Fr Sa Su")) +
              j(
                "legend",
                t("Зачтено|Counted"),
                t("Пропуск|Missed"),
                t("Сегодня|Today"),
              ),
        row("Июнь: зачтено / пропущено|June: counted / missed", "5 / 1"),
      ) +
      task(
        "14 июня|June 14",
        "Силовая · Зарядка|Strength · Routine",
        "CAL.day.detail",
        "CalendarDays",
      ) +
      actions(
        go("Выбрать период|Select range", "CAL.bulk"),
        alt("Сдвинуть план|Shift plan", "CAL.shift"),
        alt("Статистика|Statistics", "CAL.stats"),
      ),
  );
});
groupOf(21, "CAL.day", "CAL.day", (p) => {
  p("loading", "Календарь|Calendar", () => h("cinema.loading"), "TRAIN.today");
  p(
    "error",
    "Календарь|Calendar",
    () => retry("Проверьте подключение.|Check your connection.", "CAL.day"),
    "TRAIN.today",
  );

  p(
    "detail",
    "14 июня|June 14",
    () =>
      task("Силовая|Strength", "7 / 10", "TRAIN.result") +
      task(
        "Зарядка|Morning routine",
        "Ещё не отмечена|Not logged yet",
        "TRAIN.practice",
        "ListChecks",
      ),
  );
  p("missed", "13 июня|June 13", () =>
    task(
      "Зарядка|Morning routine",
      "Пропуск без причины|Missed, no reason",
      "TRAIN.today.miss",
      "ListChecks",
    ),
  );
  p(
    "future",
    "16 июня|June 16",
    () =>
      summary(
        "День B|Day B",
        "Силовая|Strength",
        "Запланировано · 10 подходов|Planned · 10 sets",
      ) + go("К расписанию|Schedule", "PROG.card"),
  );
});
groupOf(21, "CAL.bulk", "CAL.day", (p) => {
  p(
    "",
    "Отметить период|Log a period",
    () =>
      choice("Силовая/Зарядка|Strength/Routine", 0) +
      field("С|From", "07.06.2027|06/07/2027") +
      field("По|Through", "11.06.2027|06/11/2027") +
      choice(
        "Нет времени/Болею/Нет желания/День отдыха|Busy/Sick/Not feeling it/Rest day",
        1,
      ) +
      actions(
        go("Проверить|Review", "CAL.bulk.confirm"),
        alt("Убрать причины|Clear reasons", "CAL.bulk.clear"),
      ),
  );
  p(
    "confirm",
    "Подтверждение|Review changes",
    () =>
      confirmAction(
        "Отметить 3 пропуска?|Update 3 missed days?",
        "7–11 июня · Болею. Выполненные занятия не изменятся.|June 7–11 · Sick. Completed sessions stay unchanged.",
        "Отметить|Apply",
        "CAL.bulk.saved",
        "CAL.bulk",
        "main",
      ),
    "CAL.bulk",
  );
  p(
    "clear",
    "Снять отметки|Clear reasons",
    () =>
      confirmAction(
        "Убрать причины?|Clear reasons?",
        "3 пропуска останутся без причины.|3 missed days will have no reason.",
        "Убрать|Clear",
        "CAL.day",
        "CAL.bulk",
      ),
    "CAL.bulk",
  );
  p(
    "saved",
    "Пропуски|Missed days",
    () =>
      toast("Отмечено 3 дня|3 days updated") +
      panel(row("7–11 июня|June 7–11", "Болею|Sick")) +
      go("Календарь|Calendar", "CAL.day"),
  );
});
groupOf(21, "CAL.shift", "CAL.day", (p) => {
  p(
    "",
    "Сдвиг плана|Shift plan",
    () =>
      summary(
        "Неделя 3|Week 3",
        "Силовая|Strength",
        "Журнал останется без изменений.|The log stays unchanged.",
      ) +
      actions(
        go("На неделю назад|Back one week", "CAL.shift.saved"),
        alt("На неделю вперёд|Forward one week", "CAL.shift.forward"),
        alt("История|History", "CAL.shift.history"),
      ),
  );
  p(
    "history",
    "История сдвигов|Shift history",
    () =>
      panel(
        row("12 июня|Jun 12", "−1 неделя|−1 week"),
        row("5 мая|May 5", "+1 неделя|+1 week"),
      ) + alt("Отменить последний|Undo latest", "CAL.shift"),
    "CAL.shift",
  );
  p(
    "break",
    "После перерыва|After a break",
    () =>
      summary(
        "Перерыв 18 дней|18 days off",
        "Силовая|Strength",
        "Вернуться на две недели назад?|Go back two weeks?",
      ) +
      actions(
        go("Вернуться|Go back", "CAL.shift.breakSaved"),
        alt("Оставить план|Keep plan", "TRAIN.today"),
      ),
    "TRAIN.today",
  );
  for (const [suffix, n] of [
    ["saved", 2],
    ["forward", 4],
    ["breakSaved", 1],
  ])
    p(
      suffix,
      "План изменён|Plan shifted",
      () =>
        summary(
          t("Неделя |Week ") + n,
          "Силовая|Strength",
          "Отмена доступна до следующего занятия.|Undo before the next session.",
          "CircleCheck",
        ) +
        actions(
          go("Готово|Done", "TRAIN.today"),
          alt("Отменить сдвиг|Undo shift", "CAL.shift"),
        ),
    );
});
groupOf(21, "CAL.stats", "TRAIN.today", (p) => {
  p(
    "",
    "Статистика|Statistics",
    () =>
      choice("Месяц/Квартал/Год/Всё|Month/Quarter/Year/All", 0) +
      choice("Все/Силовая/Зарядка|All/Strength/Routine", 1) +
      summary(
        "90 %|90%",
        "Силовая|Strength",
        "9 из 10 · Отдых не учитывается|9 of 10 · Rest excluded",
      ) +
      panel(
        row("По неделям|By week", "9"),
        j("columns"),
        row("Серия / рекорд|Streak / best", "3 / 8"),
        row("Подходы|Sets", "81 / 90"),
        row("Разминки|Warm-ups", "7 / 9"),
      ) +
      task(
        "Причины пропусков|Missed days",
        "1 пропуск|1 missed",
        "CAL.stats.reasons",
        "CalendarDays",
      ) +
      task(
        "Вес за месяц|Weight this month",
        "−1,2 кг|−1.2 kg",
        "Z.history",
        "Scale",
      ),
  );
  p(
    "reasons",
    "Причины пропусков|Missed days",
    () =>
      panel(
        row("Болею|Sick", "1"),
        row("Нет времени|Busy", "0"),
        row("Нет желания|Not feeling it", "0"),
        row("Без причины|No reason", "0"),
      ) + panel(row("День отдыха · не пропуск|Rest day · not a miss", "2")),
    "CAL.stats",
  );
  p(
    "empty",
    "Статистика|Statistics",
    () =>
      summary(
        "Пока нет данных|No data yet",
        "",
        "Выберите другой период.|Try a different period.",
      ) + go("Все периоды|All time", "CAL.stats"),
  );
  p("loading", "Статистика|Statistics", () => h("cinema.loading"));
  p("error", "Статистика|Statistics", () =>
    retry("Проверьте подключение.|Check your connection.", "CAL.stats"),
  );
});
groupOf(22, "Z.weight", "", (p) => {
  const weight = () => field("Вес, кг|Weight, kg", "72,4|72.4");
  p(
    "",
    "Здоровье|Health",
    () =>
      summary(
        "72,4 кг|72.4 kg",
        "Сегодня|Today",
        "До цели 2,4 кг|2.4 kg to goal",
      ) +
      weight() +
      go("Записать вес|Log weight", "Z.weight.exists") +
      task("Цель|Goal", "70 кг|70 kg", "Z.goal", "Target") +
      task("История|History", "−1,2 кг|−1.2 kg", "Z.history", "History"),
  );
  p("loading", "Здоровье|Health", () => h("cinema.loading"));
  p("error", "Здоровье|Health", () =>
    retry("Проверьте подключение.|Check your connection.", "Z.weight"),
  );
  p(
    "offline",
    "Здоровье|Health",
    () =>
      DS.notice(
        t(
          "Нет сети · Показаны последние данные. Записать вес можно после подключения.|Offline · Last saved data. Connect to log weight.",
        ),
      ) +
      summary(
        "72,4 кг|72.4 kg",
        "Вчера|Yesterday",
        "До цели 2,4 кг|2.4 kg to goal",
      ) +
      task("История|History", "−1,2 кг|−1.2 kg", "Z.history", "History"),
  );
  const firstMeasurement = (action, value = "") =>
    summary(
      "Первое измерение|First weigh-in",
      "",
      "Для графика понадобится две записи.|Two records unlock the chart.",
    ) +
    field("Вес, кг|Weight, kg", value) +
    action;
  p("empty", "Здоровье|Health", () =>
    firstMeasurement(go("Сохранить|Save", "Z.weight.first")),
  );
  p(
    "pending",
    "Сохранение веса|Saving weight",
    () =>
      firstMeasurement(
        DS.button(
          "next",
          t("Сохраняем…|Saving…"),
          "primary",
          "",
          "health",
          true,
        ),
        "72,4|72.4",
      ),
    "Z.weight.empty",
  );
  p(
    "retry",
    "Ошибка сохранения веса|Could not save weight",
    () =>
      firstMeasurement(
        h("text.error", t("Не удалось сохранить вес.|Could not save weight.")) +
          go("Повторить|Retry", "Z.weight.first"),
        "72,4|72.4",
      ),
    "Z.weight.empty",
  );
  p(
    "first",
    "Вес сохранён|Weight logged",
    () =>
      summary(
        "72,4 кг|72.4 kg",
        "Сегодня|Today",
        "Первое измерение|First weigh-in",
        "CircleCheck",
      ) + go("Готово|Done", "H1"),
    "Z.weight.empty",
  );
  p(
    "exists",
    "Запись за сегодня|Today’s record",
    () =>
      confirmAction(
        "Заменить вес за сегодня?|Replace today’s weight?",
        "Было 72,6 кг, станет 72,4 кг.|72.6 kg becomes 72.4 kg.",
        "Заменить|Replace",
        "Z.weight.saved",
        "Z.weight",
        "main",
      ),
    "Z.weight",
  );
  p(
    "saved",
    "Вес сохранён|Weight logged",
    () =>
      toast("Запись обновлена|Record updated") +
      summary(
        "72,4 кг|72.4 kg",
        "Сегодня|Today",
        "−0,2 кг|−0.2 kg",
        "CircleCheck",
      ) +
      go("История|History", "Z.history"),
    "Z.weight",
  );
  p(
    "invalid",
    "Записать вес|Log weight",
    () =>
      field(
        "Вес, кг|Weight, kg",
        "0",
        "Введите вес больше нуля|Enter a positive weight",
      ) +
      actions(
        go("Записать вес|Log weight", "Z.weight.invalid"),
        alt("Отмена|Cancel", "Z.weight"),
      ),
    "Z.weight",
  );
  for (const before of [true, false])
    p(
      before ? "before" : "today",
      before ? "Перед занятием|Before training" : "Сегодня|Today",
      () =>
        summary(
          "Записать вес?|Log weight?",
          "Здоровье|Health",
          "За сегодня ещё нет записи.|No record yet today.",
        ) +
        weight() +
        actions(
          go(
            before ? "Записать и начать|Log and start" : "Сохранить|Save",
            before ? "T5.warmup" : "H1",
          ),
          alt("Пропустить|Skip", before ? "T5.warmup" : "H1"),
        ),
      before ? "TRAIN.today" : "H1",
    );
});
groupOf(22, "Z.goal", "Z.weight", (p) => {
  p(
    "",
    "Цель|Goal",
    () =>
      field("Желаемый вес, кг|Goal weight, kg", "70") +
      note(
        "Без срока. Можно изменить в любой момент.|No deadline. Change it anytime.",
      ) +
      actions(
        go("Сохранить|Save", "Z.weight"),
        del("Убрать цель|Remove goal", "Z.goal.none"),
      ),
  );
  p(
    "none",
    "Здоровье|Health",
    () =>
      summary("72,4 кг|72.4 kg", "Сегодня|Today", "−0,2 кг|−0.2 kg") +
      field("Вес, кг|Weight, kg", "72,4|72.4") +
      go("Записать вес|Log weight", "Z.weight.exists") +
      task(
        "История|History",
        "14 июня|June 14",
        "Z.history.noGoal",
        "History",
      ) +
      alt("Задать цель|Set goal", "Z.goal"),
  );
});
groupOf(22, "Z.history", "Z.weight", (p) => {
  const records = () =>
    task("14 июня|June 14", "72,4 кг|72.4 kg", "Z.history.edit", "Scale") +
    task("13 июня|June 13", "72,6 кг|72.6 kg", "Z.history.edit", "Scale") +
    alt("Добавить за другой день|Add another day", "Z.history.add");
  p(
    "",
    "История веса|Weight history",
    () =>
      choice("Месяц/Квартал/Год/Всё|Month/Quarter/Year/All", 0) +
      panel(
        row("Изменение|Change", "−1,2 кг|−1.2 kg"),
        j(
          "goalTrend",
          t("1 июн/7 июн/14 июн|Jun 1/Jun 7/Jun 14").split("/"),
          t("Цель · 70 кг|Goal · 70 kg"),
        ),
        row("Мин. / макс.|Low / high", "72,4 / 73,6|72.4 / 73.6"),
      ) +
      records(),
  );
  p(
    "add",
    "Добавить запись|Add weight",
    () =>
      field("Дата|Date", "12.06.2027|06/12/2027") +
      field("Вес, кг|Weight, kg") +
      actions(
        go("Сохранить|Save", "Z.history"),
        alt("Отмена|Cancel", "Z.history"),
      ),
    "Z.history",
  );
  p(
    "noGoal",
    "История веса|Weight history",
    () =>
      choice("Месяц/Квартал/Год/Всё|Month/Quarter/Year/All", 0) +
      panel(
        row("Изменение|Change", "−1,2 кг|−1.2 kg"),
        j("trend", t("1 июн/7 июн/14 июн|Jun 1/Jun 7/Jun 14").split("/")),
        row("Мин. / макс.|Low / high", "72,4 / 73,6|72.4 / 73.6"),
      ) +
      records(),
    "Z.goal.none",
  );
  p(
    "edit",
    "Изменить запись|Edit weight",
    () =>
      field("Дата|Date", "14.06.2027|06/14/2027") +
      field("Вес, кг|Weight, kg", "72,4|72.4") +
      actions(
        go("Сохранить|Save", "Z.history"),
        del("Удалить|Delete", "Z.history.delete"),
      ),
    "Z.history",
  );
  p(
    "delete",
    "Удаление|Delete record",
    () =>
      confirmAction(
        "Удалить запись?|Delete record?",
        "14 июня · 72,4 кг|June 14 · 72.4 kg",
        "Удалить|Delete",
        "Z.history",
        "Z.history.edit",
      ),
    "Z.history.edit",
  );
});
