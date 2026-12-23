groupOf(21, "CAL.day", "", (p) => {
  const title = "Календарь|Calendar";
  // The month and the chosen day live on one screen, on a phone the day is below.
  const selected = () => {
    const done = [2, 4, 7, 9, 11].includes(day),
      planned = [16, 18, 21, 23, 25, 28, 30].includes(day);
    const strength = (detail, to) => task("Силовая|Strength", detail, to);
    const routine = (detail, to) =>
      task("Зарядка|Morning routine", detail, to, "ListChecks");
    const name = heading(day + " июня|June " + day);
    if (day === 14)
      return (
        name +
        strength("7 из 10 · Зачтено|7 of 10 · Counted", "T5.record") +
        routine("Ещё не отмечена|Not logged yet", "TRAIN.practice")
      );
    if (day > 14)
      return (
        name +
        (planned
          ? strength("По плану · 10 подходов|Planned · 10 sets", "PROG.card")
          : "") +
        routine("По плану|Planned", "PROG.card.practice")
      );
    return (
      name +
      (done
        ? strength("10 из 10 · Зачтено|10 of 10 · Counted", "T5.record")
        : "") +
      ([8, 10, 13].includes(day)
        ? routine(
            day === 13
              ? "Пропуск · Указать причину|Missed · Add a reason"
              : "Пропуск · Не могу|Missed · Can’t",
            "TRAIN.today.miss",
          )
        : day === 4
          ? routine(
              "4 из 8 · Не зачтено|4 of 8 · Not counted",
              "TRAIN.practice.record.partial",
            )
          : routine("Зачтено|Counted", "TRAIN.practice.record"))
    );
  };
  const month = (range = []) =>
    panel(
      j(
        "period",
        t("Июнь 2027|June 2027"),
        t("Предыдущий месяц|Previous month"),
        t("Следующий месяц|Next month"),
      ),
      j("calendar", t("Пн Вт Ср Чт Пт Сб Вс|Mo Tu We Th Fr Sa Su"), day, range),
      j(
        "legend",
        t("Зачтено|Counted"),
        t("Не до конца|Partly done"),
        t("Пропуск|Missed"),
        t("Не могу|Can’t"),
        t("По плану|Planned"),
      ),
    );
  p("", title, () =>
    j(
      "split",
      month(),
      selected() + alt("Отметить период|Mark a period", "CAL.bulk"),
    ),
  );
  p("loading", title, () => j("split", j("loading.month"), j("loading")));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "CAL.day"),
  );
  groupOf(21, "CAL.bulk", "CAL.day", (bulk) =>
    bulk("", "Отметить период|Mark a period", () =>
      sheet(
        {
          base: "CAL.day",
          title,
          previous: "",
          render: () => j("split", month([7, 11]), selected()),
        },
        "Отметить период|Mark a period",
        '<div class="jr-pair">' +
          field("С|From", "07.06.2027|06/07/2027") +
          field("По|Through", "11.06.2027|06/11/2027") +
          "</div>",
        choice("Все/Силовая/Зарядка|All/Strength/Routine", 0),
        heading("Причина для 2 пропусков|Reason for 2 missed days"),
        choice(
          "Не могу/Не хочу/Без причины|I can’t/I don’t feel like it/No reason",
          0,
        ),
        go("Отметить|Apply", "CAL.day"),
        ghost("Отмена|Cancel", "CAL.day"),
      ),
    ),
  );
});
groupOf(21, "CAL.shift", "PROG.card", (p) => {
  p("", "Сдвиг плана|Shift plan", () =>
    sheet(
      "PROG.card",
      "Сдвинуть план|Shift plan",
      note(
        "Сейчас неделя 3. Записи прошлых занятий останутся.|Now on week 3. Past records stay.",
      ),
      alt("На неделю назад|Back one week", "PROG.card"),
      alt("На неделю вперёд|Forward one week", "PROG.card"),
      heading("История|History"),
      row("12 июня|June 12", "−1 неделя|−1 week"),
      row("5 мая|May 5", "+1 неделя|+1 week"),
      alt("Отменить последний сдвиг|Undo the latest", "PROG.card"),
      ghost("Закрыть|Close", "PROG.card"),
    ),
  );
  p(
    "break",
    "После перерыва|After a break",
    () =>
      panel(
        heading("Перерыв 18 дней|18 days off"),
        note(
          "Вернуть «Силовую» на две недели назад, чтобы начать легче?|Move Strength two weeks back for an easier start?",
        ),
        actions(
          alt("Вернуть|Move back", "TRAIN.today"),
          ghost("Оставить план|Keep plan", "TRAIN.today"),
        ),
      ) + over("TRAIN.today", ""),
    "",
  );
});
groupOf(21, "CAL.stats", "", (p) => {
  const title = "Статистика|Statistics";
  const filters = (period) =>
    links(
      choice("Месяц/Квартал/Год/Всё|Month/Quarter/Year/All", period),
      "CAL.stats",
      "CAL.stats",
      "CAL.stats.year",
      "CAL.stats.year",
    ) + choice("Все/Силовая/Зарядка|All/Strength/Routine", 0);
  const stats = (year) =>
    filters(year ? 2 : 0) +
    summary(
      year ? "96 %|96%" : "88 %|88%",
      year ? "2027 год|2027" : "Июнь|June",
      year
        ? "200 из 208 занятий. Ещё 30 не было возможности, они не считаются.|200 of 208 sessions. 30 more when you couldn’t train are left out."
        : "14 из 16 занятий. Ещё 2 не было возможности, они не считаются.|14 of 16 sessions. 2 more when you couldn’t train are left out.",
    ) +
    j(
      "split",
      panel(
        heading(year ? "По месяцам|By month" : "По дням|By day"),
        year
          ? j(
              "bars",
              [34, 37, 40, 36, 38, 15],
              t("янв/фев/мар/апр/май/июн|Jan/Feb/Mar/Apr/May/Jun").split("/"),
              t("40 занятий|40 sessions"),
              t("Занятия по месяцам|Sessions by month"),
            )
          : j(
              "bars",
              [1, 2, 1, 1, 1, 1, 2, 0, 2, 0, 2, 1, 0],
              t("1 июня/7 июня/13 июня|June 1/June 7/June 13").split("/"),
              t("2 занятия|2 sessions"),
              t("Занятия по дням|Sessions by day"),
            ),
        row("Подходы|Sets", year ? "1790 / 1830" : "126 / 130"),
        row("Разминки|Warm-ups", year ? "68 / 74" : "5 / 5"),
        row("Не до конца|Partly done", year ? "2" : "1"),
      ),
      panel(
        heading("Серия и рекорд|Streak and best"),
        row("Силовая|Strength", "5 / 8"),
        row("Зарядка|Morning routine", "0 / 12"),
      ) +
        panel(
          heading("Причины пропусков|Missed days"),
          row("Не могу|Can’t", year ? "30" : "2"),
          row("Не хочу|Don’t feel like it", year ? "5" : "0"),
          row("Без причины|No reason", "1"),
        ),
    ) +
    task(
      "Вес|Weight",
      year
        ? "−4,1 кг за год|−4.1 kg this year"
        : "−1,2 кг за месяц|−1.2 kg this month",
      "Z.weight",
      "Scale",
    );
  p("", title, () => stats(false));
  p("year", title, () => stats(true));
  p(
    "empty",
    title,
    () =>
      filters(0) +
      summary(
        "Пока нет данных|No data yet",
        "",
        "Выберите другой период.|Try a different period.",
        "Inbox",
      ) + go("За всё время|All time", "CAL.stats.year"),
  );
  p("loading", title, () => j("loading.chart"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "CAL.stats"),
  );
});
groupOf(22, "Z.weight", "", (p) => {
  const title = "Здоровье|Health";
  // Today's weight, the chart and the records on one page.
  // "due" is the same page before today's weight is logged.
  const page = ({ goal = true, readonly = false, due = readonly } = {}) => {
    const records = [
      ["14 июня|June 14", "72,4 кг|72.4 kg"],
      ["12 июня|June 12", "72,6 кг|72.6 kg"],
      ["7 июня|June 7", "73,1 кг|73.1 kg"],
    ].slice(+due);
    const dates = t(
      due
        ? "1 июн/7 июн/12 июн|Jun 1/Jun 7/Jun 12"
        : "1 июн/7 июн/14 июн|Jun 1/Jun 7/Jun 14",
    ).split("/");
    const change = due ? "−1,0 кг|−1.0 kg" : "−1,2 кг|−1.2 kg";
    const toGoal = due
      ? "До цели 2,6 кг|2.6 kg to goal"
      : "До цели 2,4 кг|2.4 kg to goal";
    return (
      summary(
        due ? "72,6 кг|72.6 kg" : "72,4 кг|72.4 kg",
        due ? "12 июня|June 12" : "Сегодня|Today",
        goal ? toGoal : "−1,2 кг за месяц|−1.2 kg this month",
      ) +
      (readonly
        ? ""
        : actions(
            due
              ? go("Записать за сегодня|Log today", "Z.history.add")
              : go("Изменить вес|Edit weight", "Z.history.edit"),
            alt(
              goal ? "Цель · 70 кг|Goal · 70 kg" : "Задать цель|Set a goal",
              "Z.goal",
            ),
          )) +
      j(
        "split",
        panel(
          choice("Месяц/Квартал/Год/Всё|Month/Quarter/Year/All", 0),
          j(
            "trend",
            dates,
            [
              [1, 73.6],
              [3, 73.3],
              [5, 73.4],
              [7, 73.1],
              [9, 72.8],
              [12, 72.6],
              [14, 72.4],
            ].slice(0, due ? -1 : undefined),
            goal ? [t("Цель 70 кг|Goal 70 kg"), 70] : null,
            t(due ? "72,6|72.6" : "72,4|72.4"),
          ),
          row("Изменение|Change", change),
          row(
            "Мин. / макс.|Low / high",
            due ? "72,6 / 73,6|72.6 / 73.6" : "72,4 / 73,6|72.4 / 73.6",
          ),
        ),
        heading("Записи|Records") +
          (readonly
            ? panel(...records.map(([date, value]) => row(date, value)))
            : records
                .map(([date, value]) =>
                  jump(j("dated", t(date), t(value)), "Z.history.edit"),
                )
                .join("") +
              alt("Добавить за другой день|Add another day", "Z.history.add") +
              ghost("Показать ещё|Show more", "Z.weight")),
      )
    );
  };
  p("", title, () => page());
  p("due", title, () => page({ due: true }));
  p("loading", title, () => j("loading.chart"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "Z.weight"),
  );
  p(
    "offline",
    title,
    () =>
      offline("Показана сохранённая копия|This is a saved copy") + page({ readonly: true }),
  );
  const first = (action, value = "", error = "", failure = "") =>
    summary(
      "Первое измерение|First weigh-in",
      "",
      "Для графика понадобится две записи.|Two records unlock the chart.",
      "Balance",
    ) +
    failure +
    field("Вес, кг|Weight, kg", value, error) +
    action;
  p("empty", title, () => first(go("Сохранить|Save", "Z.weight")));
  p("pending", title, () =>
    first(
      DS.button("next", t("Сохраняем…|Saving…"), "primary", "", "health", true),
      "72,4|72.4",
    ),
  );
  p("retry", title, () =>
    first(
      go("Повторить|Retry", "Z.weight"),
      "72,4|72.4",
      "",
      h("text.error", t("Не удалось сохранить вес.|Could not save weight.")),
    ),
  );
  p("invalid", title, () =>
    first(
      go("Сохранить|Save", "Z.weight.invalid"),
      "0",
      "Введите вес больше нуля|Enter a positive weight",
    ),
  );
  p(
    "before",
    "Перед занятием|Before training",
    () =>
      summary(
        "Записать вес?|Log weight?",
        "Перед «Силовой»|Before Strength",
        "За сегодня ещё нет записи.|No record yet today.",
      ) +
      field("Вес, кг|Weight, kg", "72,4|72.4") +
      actions(
        go("Записать и начать|Log and start", "T5"),
        ghost("Пропустить|Skip", "T5"),
      ),
    "TRAIN.today",
  );
  groupOf(22, "Z.goal", "Z.weight", (goal) => {
    goal("", "Цель|Goal", () =>
      sheet(
        "Z.weight",
        "Цель|Goal",
        field("Желаемый вес, кг|Goal weight, kg", "70"),
        note(
          "Без срока. Можно изменить в любой момент.|No deadline. Change it anytime.",
        ),
        go("Сохранить|Save", "Z.weight"),
        del("Убрать цель|Remove goal", "Z.goal.none"),
        ghost("Отмена|Cancel", "Z.weight"),
      ),
    );
    goal("none", title, () => page({ goal: false }), "");
  });
});
groupOf(22, "Z.history", "Z.weight", (p) => {
  const form = (title, value, ...buttons) =>
    sheet(
      value ? "Z.weight" : "Z.weight.due",
      title,
      field("Дата|Date", "14.06.2027|06/14/2027"),
      field("Вес, кг|Weight, kg", value),
      ...buttons,
      ghost("Отмена|Cancel", "Z.weight"),
    );
  const save = () => go("Сохранить|Save", "Z.weight");
  p("add", "Записать вес|Log weight", () =>
    form("Записать вес|Log weight", "", save()),
  );
  p("edit", "Изменить запись|Edit weight", () =>
    form(
      "Изменить запись|Edit weight",
      "72,4|72.4",
      save(),
      del("Удалить|Delete", "Z.history.delete"),
    ),
  );
  p("delete", "Удаление|Delete record", () =>
    confirmAction(
      "Удалить запись?|Delete record?",
      "14 июня · 72,4 кг|June 14 · 72.4 kg",
      "Удалить|Delete",
      "Z.weight",
      "Z.weight",
    ),
  );
});
