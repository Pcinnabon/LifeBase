// Finished activities stay at the end of the same list, folded.
function archiveToggle(open) {
  return jump(
    DS.button(
      "archive",
      t("Архив · 2|Archive · 2") + art[open ? "ChevronUp" : "ChevronDown"],
      "soft",
    ).replace("<button", '<button aria-expanded="' + open + '"'),
    open ? "PROG.list" : "PROG.archive",
  );
}
// Long forms show a failed save right under the bar.
const notSaved = () =>
  h(
    "text.error",
    t("Не сохранено. Проверьте подключение.|Not saved. Check your connection."),
  );
function programs(open) {
  const archived = (name, detail) =>
    panel(
      row(name, detail),
      actions(
        alt("Восстановить|Restore", "PROG.card.days"),
        del("Удалить навсегда|Delete permanently", "PROG.archive.delete"),
      ),
    );
  return (
    task("Силовая|Strength", "Пн · Ср · Пт|Mon · Wed · Fri", "PROG.card") +
    task(
      "Зарядка|Morning routine",
      "Каждый день|Every day",
      "PROG.card.practice",
      "ListChecks",
    ) +
    alt("Порядок на сегодня|Order on Today", "HOME.order") +
    archiveToggle(open) +
    (open
      ? archived("Бег|Running", "До 9 мая|Until May 9") +
        archived("Йога|Yoga", "До 2 апреля|Until April 2")
      : "")
  );
}
groupOf(20, "PROG.list", "", (p) => {
  const title = "Мои занятия|My activities";
  p("", title, () => programs(false));
  p(
    "empty",
    title,
    () =>
      summary(
        "Нет занятий|No activities",
        "",
        "Возьмите пример или соберите своё.|Use a sample or build your own.",
        "Lift",
      ) +
      go("Добавить|Add", "PROG.new") +
      archiveToggle(false),
  );
  p("loading", title, () => h("cinema.loading"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "PROG.list"),
  );
});
groupOf(20, "PROG.new", "PROG.list", (p) => {
  p("", "Новое занятие|New activity", () =>
    sheet(
      "PROG.list",
      "Новое занятие|New activity",
      task(
        "Из примеров|Samples",
        "Готовые занятия|Ready activities",
        "PROG.new.samples",
        "Library",
      ),
      task("Из файла|From a file", "JSON", "PROG.new.preview", "FileJson"),
      task(
        "Программа с нуля|New program",
        "Фазы и нагрузки|Phases and loads",
        "PROG.edit",
        "Pencil",
      ),
      task(
        "Чек-лист с нуля|New checklist",
        "Полный и короткий|Full and short",
        "PROG.practice",
        "ListChecks",
      ),
      ghost("Отмена|Cancel", "PROG.list"),
    ),
  );
  p(
    "samples",
    "Примеры|Samples",
    () =>
      task(
        "Силовая|Strength",
        "3 раза в неделю · Гантели|3 days a week · Dumbbells",
        "PROG.new.preview",
      ) +
      task(
        "Зарядка|Morning routine",
        "Каждый день · Без оборудования|Every day · No equipment",
        "PROG.practice",
        "ListChecks",
      ),
  );
  // The same preview for a sample and a file. A mistake in the file is shown in its place.
  const preview = (error) =>
    summary(
      "Силовая|Strength",
      "3 раза в неделю|3 days a week",
      "8 недель · Гантели|8 weeks · Dumbbells",
    ) +
    panel(
      row("Фазы|Phases", "2 × 4 недели|2 × 4 weeks"),
      row("День A|Day A", "Приседания, планка|Squats, plank"),
      error
        ? h(
            "text.error",
            t(
              "Приседания: укажите нагрузку второй фазы.|Squats: add a load for phase 2.",
            ),
          )
        : "",
      row("День B|Day B", "Тяга, отжимания|Rows, push-ups"),
    );
  p(
    "preview",
    "Просмотр|Preview",
    () =>
      preview(false) +
      actions(
        go("Выбрать дни|Choose days", "PROG.card.days"),
        alt("Изменить перед стартом|Edit first", "PROG.edit"),
      ),
    "PROG.new",
  );
  p(
    "invalid",
    "Просмотр|Preview",
    () =>
      preview(true) +
      actions(
        go("Исправить в редакторе|Fix in the editor", "PROG.edit"),
        alt("Выбрать другой файл|Pick another file", "PROG.new.preview"),
      ),
    "PROG.new",
  );
});
groupOf(20, "PROG.practice", "PROG.list", (p) => {
  const title = "Чек-лист|Checklist";
  const form = () =>
    [
      field("Название|Name", "Зарядка|Morning routine"),
      panel(
        editRow(
          "Ходьба|Walk",
          "02:00 · И в короткой|02:00 · Also in short",
          "",
          "first",
        ),
        editRow(
          "Растяжка|Stretch",
          "03:00 · И в короткой|03:00 · Also in short",
        ),
        editRow("Дыхание|Breathing", "07:00", "", "last"),
      ),
      panel(
        heading("Новый пункт|New item"),
        field("Что сделать|What to do", "Планка|Plank"),
        field("Секунды или повторы|Seconds or reps", "30"),
        field("Подсказка|Tip"),
        choice("На каждую сторону|Each side"),
        j("checked", t("В короткой версии|In the short version"), ""),
        alt("Добавить пункт|Add item", "PROG.practice"),
      ),
    ].join("");
  const save = { save: "PROG.practice.saving", leave: "PROG.practice.leave" };
  p("", title, form, "PROG.list", save);
  p("saving", title, form, "PROG.list", { saved: "PROG.card.practice" });
  p("leave", title, () =>
    leaving(
      "PROG.practice",
      "Изменения в «Зарядке» ещё не сохранены.|Your changes to Morning routine aren’t saved yet.",
      "PROG.practice.saving",
      "PROG.card.practice",
    ),
  );
  p("error", title, () => notSaved() + form(), "PROG.list", {
    ...save,
    failed: true,
  });
});
groupOf(20, "PROG.card", "PROG.list", (p) => {
  const manage = (edit) =>
    actions(
      go("Изменить|Edit", edit),
      alt("Расписание|Schedule", "PROG.card.days"),
      edit === "PROG.edit"
        ? alt("Сдвинуть план|Shift plan", "CAL.shift")
        : "",
      alt("Скачать JSON|Download JSON"),
      alt("В архив|Archive", "PROG.archive.confirm"),
    );
  p(
    "",
    "Силовая|Strength",
    () =>
      summary(
        "Неделя 3|Week 3",
        "Фаза 1 из 2|Phase 1 of 2",
        "Пн · Ср · Пт|Mon · Wed · Fri",
      ) +
      panel(
        row("День A|Day A", "14 июня|June 14"),
        row("День B|Day B", "16 июня|June 16"),
      ) +
      task(
        "Статистика|Statistics",
        "Серия 5 · рекорд 8|Streak 5 · best 8",
        "CAL.stats",
        "ChartColumn",
      ) +
      manage("PROG.edit"),
  );
  p(
    "practice",
    "Зарядка|Morning routine",
    () =>
      summary(
        "Каждый день|Every day",
        "Чек-лист|Checklist",
        "Рекорд 12 дней подряд|Best streak: 12 days",
      ) +
      panel(
        row("Полная · 3 пункта|Full · 3 items", "12 мин|12 min"),
        row("Короткая · 2 пункта|Short · 2 items", "5 мин|5 min"),
      ) +
      task(
        "Статистика|Statistics",
        "10 из 13 дней|10 of 13 days",
        "CAL.stats",
        "ChartColumn",
      ) +
      manage("PROG.practice"),
  );
  p(
    "days",
    "Расписание|Schedule",
    () =>
      sheet(
        "PROG.card",
        "Расписание|Schedule",
        field("Начало|Starts", "14.06.2027|06/14/2027"),
        choice("Пн/Вт/Ср/Чт/Пт/Сб/Вс|Mo/Tu/We/Th/Fr/Sa/Su", 0, 2, 4),
        note(
          "Для этой программы нужно 3 дня.|This program needs 3 days a week.",
        ),
        go("Сохранить|Save", "PROG.card"),
        ghost("Отмена|Cancel", "PROG.card"),
      ),
    "PROG.card",
  );
});
groupOf(20, "PROG.edit", "PROG.confirm", (p) => {
  const form = () =>
      j(
        "editor",
        field("Название|Name", "Силовая|Strength") +
          field("Занятий в неделю|Sessions per week", "3") +
          heading("Фазы|Phases") +
          editRow("Разгон|Build-up", "4 недели|4 weeks", "", "first") +
          editRow("Сила|Strength", "4 недели|4 weeks", "", "last") +
          note("Последняя фаза повторяется.|The last phase repeats.") +
          alt("Добавить фазу|Add phase"),
        heading("Дни по очереди|Days in turn") +
          editRow(
            "День A|Day A",
            "2 варианта · 5 упражнений|2 variants · 5 exercises",
            "PROG.edit.day",
            "first",
          ) +
          editRow(
            "День B|Day B",
            "1 вариант · 4 упражнения|1 variant · 4 exercises",
            "PROG.edit.day",
            "last",
          ) +
          alt("Добавить день|Add day", "PROG.edit.day"),
      ) +
      note(
        "Записи прошлых занятий не изменятся.|Logged sessions stay as they are.",
      );
  const save = { save: "PROG.edit.warning", leave: "PROG.confirm" };
  p("", "Редактор|Editor", form, "PROG.confirm", save);
  p("saving", "Редактор|Editor", form, "PROG.confirm", { saved: "PROG.card" });
  p("error", "Редактор|Editor", () => notSaved() + form(), "PROG.confirm", {
    ...save,
    failed: true,
  });
  p(
    "warning",
    "План изменится|Plan will move",
    () =>
      ask(
        "PROG.edit",
        "Сохранить изменения?|Save changes?",
        "Следующим занятием станет день B вместо A. Прошлые записи не изменятся.|The next session becomes day B instead of A. Past records stay.",
        go("Сохранить|Save", "PROG.edit.saving"),
        alt("Вернуться|Go back", "PROG.edit"),
      ),
    "PROG.edit",
  );
  p(
    "day",
    "День A|Day A",
    () =>
      field("Название|Name", "Ноги и корпус|Legs and core") +
      choice(
        "Вариант 1/Вариант 2/+ Вариант|Variant 1/Variant 2/+ Variant",
        0,
      ) +
      j(
        "editor",
        heading("Упражнения|Exercises") +
          editRow(
            "Приседания|Squats",
            "3 × 8–10 · 12 кг|3 × 8–10 · 12 kg",
            "PROG.edit.load",
            "first",
          ) +
          editRow("Планка|Plank", "2 × 00:45", "PROG.edit.load", "last") +
          alt("Добавить упражнение|Add exercise", "PROG.edit.load"),
        heading("Разминка|Warm-up") +
          editRow("Ходьба|Walk", "2:00", "", "first") +
          editRow("Вращения плеч|Shoulder circles", "1:00", "", "last") +
          alt("Добавить пункт|Add item"),
      ) +
      go("Готово|Done", "PROG.edit"),
    "PROG.edit",
  );
  p(
    "load",
    "Упражнение|Exercise",
    () =>
      sheet(
        "PROG.edit.day",
        "Упражнение|Exercise",
        field("Название|Name", "Приседания|Squats"),
        choice("Разгон/Сила|Build-up/Strength", 0),
        '<div class="jr-pair">' +
          field("Подходы|Sets", "3") +
          field("Повторения|Reps", "8–10") +
          field("Время, с|Duration, s") +
          field("Вес, кг|Weight, kg", "12") +
          field("Отдых, с|Rest, s", "90") +
          field("Подсказка|Tip") +
          "</div>",
        choice("На каждую сторону|Per side"),
        go("Готово|Done", "PROG.edit.day"),
      ),
    "PROG.edit.day",
  );
});
groupOf(20, "PROG.confirm", "PROG.edit", (p) =>
  p("", "Редактор|Editor", () =>
    leaving(
      "PROG.edit",
      "Изменения в «Силовой» ещё не сохранены.|Your changes to Strength aren’t saved yet.",
      "PROG.edit.warning",
      "PROG.card",
    ),
  ),
);
groupOf(20, "PROG.archive", "PROG.list", (p) => {
  const list = {
    id: "PROG.list",
    base: "PROG.list",
    title: "Мои занятия|My activities",
    previous: "",
    render: () => programs(true),
  };
  p("", "Архив|Archive", () => over(list, ""));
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
        "PROG.list",
        "PROG.archive",
        "danger",
        list,
      ),
    "PROG.archive",
  );
});
