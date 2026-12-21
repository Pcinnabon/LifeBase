groupOf(20, "PROG.list", "TRAIN.today", (p) => {
  p(
    "",
    "Мои занятия|My activities",
    () =>
      task("Силовая|Strength", "Пн · Ср · Пт|Mon · Wed · Fri", "PROG.card") +
      task(
        "Зарядка|Morning routine",
        "Каждый день|Every day",
        "PROG.practice.edit",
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
        "LifeBase",
        "Создайте занятие или восстановите из архива.|Create an activity or restore an archived one.",
      ) +
      actions(
        go("Добавить|Add", "PROG.new"),
        alt("Архив|Archive", "PROG.archive"),
      ),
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
      ) +
      task("Загрузить файл|Import a file", "JSON", "PROG.new.file") +
      task(
        "С нуля|Start from scratch",
        "Фазы и нагрузки|Phases and loads",
        "PROG.edit",
      ) +
      task(
        "Чек-лист|Checklist",
        "Полная и короткая версии|Full and short versions",
        "PROG.practice",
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
          go("Расписание|Schedule", "PROG.card.daily"),
        ),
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
      task("Статистика|Statistics", "90 % · 3 / 8", "CAL.stats") +
      actions(
        go("Изменить|Edit", "PROG.edit"),
        alt("Расписание|Schedule", "PROG.card.days"),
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
          task("Фазы|Phases", "2 × 4 недели|2 × 4 weeks", "PROG.edit.phase"),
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
      summary(
        "Проверить план|Review plan",
        "Силовая|Strength",
        "После смены фаз следующим будет день B вместо A. Журнал не изменится.|New phases move the next session from A to B. Your log is preserved.",
        "CircleAlert",
      ) +
      actions(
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
          field("Вес, кг|Weight, kg", "12") +
          field("Отдых, с|Rest, s", "90") +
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
      ) + alt("К редактору|Back to editor", "PROG.edit"),
    "PROG.edit",
  );
});
groupOf(20, "PROG.confirm", "PROG.edit", (p) =>
  p(
    "",
    "Редактор|Editor",
    () =>
      summary(
        "Выйти без сохранения?|Discard changes?",
        "Силовая|Strength",
        "Черновик не сохранится.|There will be no draft.",
        "CircleAlert",
      ) +
      actions(
        go("Остаться|Stay", "PROG.edit"),
        del("Выйти без сохранения|Discard and exit", "PROG.card"),
      ),
  ),
);
groupOf(20, "PROG.archive", "PROG.list", (p) => {
  p(
    "",
    "Архив|Archive",
    () =>
      summary(
        "Силовая|Strength",
        "8 недель|8 weeks",
        "История и статистика сохранены.|History and statistics preserved.",
      ) +
      task("Статистика|Statistics", "90 %", "CAL.stats") +
      actions(
        go("Восстановить|Restore", "PROG.card.days"),
        del("Удалить навсегда|Delete permanently", "PROG.archive.delete"),
      ),
  );
  p(
    "confirm",
    "Архив|Archive",
    () =>
      summary(
        "В архив?|Archive activity?",
        "Силовая|Strength",
        "Занятие исчезнет из расписания. История останется.|Remove from schedule and keep history.",
      ) +
      actions(
        go("В архив|Archive", "PROG.archive"),
        alt("Отмена|Cancel", "PROG.card"),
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
        "PROG.archive",
      ),
    "PROG.archive",
  );
  p(
    "empty",
    "Архив|Archive",
    () =>
      summary(
        "Архив пуст|Archive empty",
        "LifeBase",
        "Здесь будут завершённые занятия.|Finished activities will appear here.",
      ) + go("Мои занятия|My activities", "PROG.list"),
  );
});
