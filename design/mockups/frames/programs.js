groupOf(20, "PROG.list", "TRAIN.today", (p) => {
  p(
    "",
    "Мои занятия|My activities",
    () =>
      task("Силовая|Strength", "Пн · Ср · Пт|Mon · Wed · Fri", "PROG.card") +
      task(
        "Зарядка|Morning routine",
        "Каждый день|Every day",
        "PROG.card.practice",
        "ListChecks",
      ) +
      actions(
        go("Добавить занятие|Add activity", "PROG.new"),
        alt("Порядок на сегодня|Order on Today", "HOME.order"),
        alt("Архив|Archive", "PROG.archive"),
      ),
  );
  p(
    "empty",
    "Мои занятия|My activities",
    () =>
      summary(
        "Нет занятий|No activities",
        "",
        "Создайте занятие или восстановите из архива.|Create an activity or restore an archived one.",
      ) +
      actions(
        go("Добавить|Add", "PROG.new"),
        alt("Архив|Archive", "PROG.archive"),
      ),
  );
  p("loading", "Мои занятия|My activities", () => h("cinema.loading"));
  p("error", "Мои занятия|My activities", () =>
    retry("Проверьте подключение.|Check your connection.", "PROG.list"),
  );
});
groupOf(20, "PROG.new", "PROG.list", (p) => {
  p(
    "",
    "Новое занятие|New activity",
    () =>
      task(
        "Из примеров|Samples",
        "Выбрать готовое занятие|Choose an activity",
        "PROG.new.samples",
        "Library",
      ) +
      task(
        "Загрузить файл|Import a file",
        "JSON",
        "PROG.new.file",
        "FileJson",
      ) +
      task(
        "С нуля|Start from scratch",
        "Фазы и нагрузки|Phases and loads",
        "PROG.edit",
        "Pencil",
      ) +
      task(
        "Чек-лист|Checklist",
        "Полная и короткая версии|Full and short versions",
        "PROG.practice",
        "ListChecks",
      ),
  );
  p(
    "samples",
    "Примеры|Samples",
    () =>
      summary(
        "Силовая|Strength",
        "3 раза в неделю|3 days a week",
        "8 недель · Гантели|8 weeks · Dumbbells",
      ) +
      go("Выбрать дни|Pick days", "PROG.card.days") +
      alt("Изменить|Edit", "PROG.edit") +
      task(
        "Зарядка|Morning routine",
        "Без оборудования|No equipment",
        "PROG.practice",
        "ListChecks",
      ),
    "PROG.new",
  );
  p(
    "file",
    "Импорт|Import",
    () =>
      panel(
        row("Файл|File", "strength.json"),
        row("Фазы|Phases", "2"),
        row("Занятий в неделю|Sessions per week", "3"),
      ) +
      actions(
        go("Выбрать дни|Choose days", "PROG.card.days"),
        alt("Изменить|Edit", "PROG.edit"),
        alt("Другой файл|Replace file", "PROG.new"),
      ),
    "PROG.new",
  );
  p(
    "invalid",
    "Импорт|Import",
    () =>
      summary(
        "Ошибка в файле|Invalid file",
        "strength.json",
        "День A · Укажите нагрузку второй фазы.|Day A · Add a load for phase 2.",
        "CircleAlert",
      ) + go("Выбрать другой файл|Pick another file", "PROG.new.file"),
    "PROG.new",
  );
});
groupOf(20, "PROG.practice", "PROG.new", (p) => {
  for (const edit of [false, true])
    p(
      edit ? "edit" : "",
      edit ? "Изменить занятие|Edit activity" : "Чек-лист|Checklist",
      () =>
        field("Название|Name", "Зарядка|Morning routine") +
        choice("Полная/Короткая|Full/Short", 0) +
        panel(
          row("Ходьба|Walk", "02:00"),
          row("Растяжка|Stretch", "03:00"),
          row("Дыхание|Breathing", "07:00"),
        ) +
        actions(
          alt("Добавить пункт|Add item", "PROG.practice.item"),
          alt("Короткая версия|Short version", "PROG.practice.short"),
          edit
            ? go("Сохранить|Save", "PROG.card.practice")
            : go("Расписание|Schedule", "PROG.card.daily"),
        ),
      edit ? "PROG.card.practice" : "PROG.new",
    );
  p(
    "short",
    "Короткая версия|Short version",
    () =>
      panel(row("Ходьба|Walk", "02:00"), row("Растяжка|Stretch", "03:00")) +
      go("Сохранить|Save", "PROG.practice"),
    "PROG.practice",
  );
  p(
    "item",
    "Новый пункт|New item",
    () =>
      field("Название|Name", "Планка|Plank") +
      field("Длительность|Duration", "00:30") +
      field("Подсказка|Tip") +
      go("Добавить|Add", "PROG.practice"),
    "PROG.practice",
  );
});
groupOf(20, "PROG.card", "PROG.list", (p) => {
  p(
    "",
    "Силовая|Strength",
    () =>
      summary(
        "Неделя 3|Week 3",
        "Фаза 1|Phase 1",
        "Пн · Ср · Пт|Mon · Wed · Fri",
      ) +
      panel(row("День A|Day A", "14.06"), row("День B|Day B", "16.06")) +
      task(
        "Статистика|Statistics",
        "90 % · серия 3, рекорд 8|90% · streak 3, best 8",
        "CAL.stats",
        "ChartColumn",
      ) +
      actions(
        go("Изменить|Edit", "PROG.edit"),
        alt("Расписание|Schedule", "PROG.card.days"),
        alt("Скачать JSON|Download JSON", "PROG.card.export"),
        alt("В архив|Archive", "PROG.archive.confirm"),
      ),
  );
  p(
    "practice",
    "Зарядка|Morning routine",
    () =>
      summary(
        "Зарядка|Morning routine",
        "Каждый день|Every day",
        "Серия 5 дней · рекорд 12|5 day streak · best 12",
      ) +
      panel(
        row("Полная · 3 пункта|Full · 3 items", "12 мин|12 min"),
        row("Короткая · 2 пункта|Short · 2 items", "5 мин|5 min"),
      ) +
      task(
        "Статистика|Statistics",
        "92 % за месяц|92% this month",
        "CAL.stats",
        "ChartColumn",
      ) +
      actions(
        go("Изменить|Edit", "PROG.practice.edit"),
        alt("Расписание|Schedule", "PROG.card.daily"),
        alt("Скачать JSON|Download JSON", "PROG.card.export"),
        alt("В архив|Archive", "PROG.archive.confirm"),
      ),
  );
  for (const daily of [false, true])
    p(
      daily ? "daily" : "days",
      "Расписание|Schedule",
      () =>
        field("Начало|Starts", "14.06.2027|06/14/2027") +
        choice(
          "Пн/Вт/Ср/Чт/Пт/Сб/Вс|Mo/Tu/We/Th/Fr/Sa/Su",
          ...(daily ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 4]),
        ) +
        note(
          daily
            ? "Любые дни недели|Choose any days"
            : "Выберите 3 дня|Choose 3 days",
        ) +
        go("Сохранить|Save", "PROG.list"),
      "PROG.card",
    );
  p(
    "export",
    "Экспорт|Export",
    () =>
      summary(
        "strength.json",
        "Силовая|Strength",
        "Без расписания и личной истории.|Excludes schedule and personal history.",
        "CircleCheck",
      ) + go("Готово|Done", "PROG.card"),
    "PROG.card",
  );
});
groupOf(20, "PROG.edit", "PROG.confirm", (p) => {
  p(
    "",
    "Редактор занятия|Activity editor",
    () =>
      j(
        "editor",
        field("Название|Name", "Силовая|Strength") +
          field("Занятий в неделю|Sessions per week", "3") +
          task(
            "Фазы|Phases",
            "2 × 4 недели|2 × 4 weeks",
            "PROG.edit.phase",
            "Layers",
          ),
        task("День A|Day A", "2 варианта|2 variants", "PROG.edit.day") +
          task("День B|Day B", "1 вариант|1 variant", "PROG.edit.day"),
      ) +
      note("Изменения не затронут журнал.|Changes preserve logged sessions.") +
      go("Сохранить|Save", "PROG.card"),
  );
  p(
    "warning",
    "План изменится|Plan will move",
    () =>
      ask(
        "PROG.edit",
        "Сохранить изменения?|Save changes?",
        "После смены фаз следующим будет день B вместо A. Журнал не изменится.|New phases move the next session from A to B. Your log is preserved.",
        go("Сохранить|Save", "PROG.card"),
        alt("Вернуться|Go back", "PROG.edit"),
      ),
    "PROG.edit",
  );
  p(
    "phase",
    "Фазы|Phases",
    () =>
      field("Фаза 1 · недели|Phase 1 · weeks", "4") +
      field("Фаза 2 · недели|Phase 2 · weeks", "4") +
      note("Последняя фаза повторяется.|The last phase repeats.") +
      go("Готово|Done", "PROG.edit.warning"),
    "PROG.edit",
  );
  p(
    "day",
    "День A|Day A",
    () =>
      choice("Вариант 1/Вариант 2|Variant 1/Variant 2", 0) +
      field("Разминка|Warm-up", "Ходьба|Walk") +
      task("Приседания|Squats", "3 × 10", "PROG.edit.load") +
      actions(
        alt("Добавить упражнение|Add exercise", "PROG.edit.load"),
        go("Готово|Done", "PROG.edit"),
      ),
    "PROG.edit",
  );
  p(
    "load",
    "Упражнение|Exercise",
    () =>
      j(
        "sheet",
        field("Название|Name", "Приседания|Squats") +
          choice("Фаза 1/Фаза 2|Phase 1/Phase 2", 0) +
          field("Подходы|Sets", "3") +
          field("Повторения|Reps", "8–10") +
          field("Время, с|Duration, s") +
          field("Вес, кг|Weight, kg", "12") +
          field("Отдых, с|Rest, s", "90") +
          choice("На каждую сторону|Per side") +
          field("Подсказка|Tip") +
          go("Готово|Done", "PROG.edit.day"),
      ),
    "PROG.edit.day",
  );
  p(
    "invalid",
    "Расписание|Schedule",
    () =>
      field(
        "Занятий в неделю|Sessions per week",
        "8",
        "Выберите от 1 до 7|Choose 1 to 7",
      ) +
      actions(
        go("Сохранить|Save", "PROG.edit.invalid"),
        alt("К редактору|Back to editor", "PROG.edit"),
      ),
    "PROG.edit",
  );
});
groupOf(20, "PROG.confirm", "PROG.edit", (p) =>
  p("", "Редактор|Editor", () =>
    ask(
      "PROG.edit",
      "Сбросить изменения?|Discard changes?",
      "Несохранённые изменения будут потеряны.|Your changes haven’t been saved.",
      go("Сбросить|Discard", "PROG.card"),
      alt("Продолжить|Keep editing", "PROG.edit"),
    ),
  ),
);
groupOf(20, "PROG.archive", "PROG.list", (p) => {
  p(
    "",
    "Архив|Archive",
    () =>
      task(
        "Силовая|Strength",
        "8 недель · до 9 мая|8 weeks · until May 9",
        "PROG.archive.item",
      ) +
      task(
        "Растяжка|Stretching",
        "Каждый день · до 2 апреля|Every day · until April 2",
        "PROG.archive.item",
        "ListChecks",
      ),
  );
  p(
    "item",
    "Архив|Archive",
    () =>
      summary(
        "Силовая|Strength",
        "8 недель|8 weeks",
        "История и статистика сохранены.|History and statistics preserved.",
      ) +
      task("Статистика|Statistics", "90 %|90%", "CAL.stats", "ChartColumn") +
      actions(
        go("Восстановить|Restore", "PROG.card.days"),
        del("Удалить навсегда|Delete permanently", "PROG.archive.delete"),
      ),
    "PROG.archive",
  );
  p(
    "confirm",
    "Архив|Archive",
    () =>
      confirmAction(
        "Убрать «Силовую» в архив?|Archive Strength?",
        "Занятие исчезнет из расписания. История останется.|It leaves the schedule. Your history stays.",
        "В архив|Archive",
        "PROG.archive",
        "PROG.card",
        "main",
      ),
    "PROG.card",
  );
  p(
    "delete",
    "Удаление|Delete activity",
    () =>
      confirmAction(
        "Удалить навсегда?|Delete forever?",
        "Будут удалены все записи и статистика.|All records and statistics will be lost.",
        "Удалить|Delete",
        "PROG.archive.empty",
        "PROG.archive.item",
      ),
    "PROG.archive.item",
  );
  p(
    "empty",
    "Архив|Archive",
    () =>
      summary(
        "Архив пуст|Archive empty",
        "",
        "Здесь будут завершённые занятия.|Finished activities will appear here.",
      ) + go("Мои занятия|My activities", "PROG.list"),
  );
});
