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
  const archived = (name, detail, glyph) =>
    task(name, detail, "PROG.archive.menu", glyph);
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
        archived("Йога|Yoga", "До 2 апреля|Until April 2", "ListChecks")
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
  p("loading", title, () => j("loading"));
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
      row("День A|Day A", "Приседания, тяга, отжимания, планка|Squats, rows, push-ups, plank"),
      error
        ? h(
            "text.error",
            t(
              "Приседания: укажите нагрузку второй фазы.|Squats: add a load for phase 2.",
            ),
          )
        : "",
      row("День B|Day B", "Выпады, жим, мостик|Lunges, press, bridge"),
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
// One set of fields for an exercise of a program and an item of a checklist.
const loadFields = ({ sets, reps, time, weight, rest, tip, checks }) =>
  '<div class="jr-pair">' +
  field("Подходы|Sets", sets) +
  field("Повторения|Reps", reps) +
  field("Время, с|Duration, s", time) +
  (weight === undefined ? "" : field("Вес, кг|Weight, kg", weight)) +
  field("Отдых, с|Rest, s", rest) +
  "</div>" +
  field("Подсказка|Tip", tip) +
  "<div>" +
  checks
    .map(([name, on]) => j(on ? "checked" : "set", t(name), ""))
    .join("") +
  "</div>";
groupOf(20, "PROG.practice", "PROG.list", (p) => {
  const title = "Чек-лист|Checklist";
  const form = () =>
    [
      field("Название|Name", "Зарядка|Morning routine"),
      field("Описание|Description"),
      panel(
        heading("Пункты|Items"),
        editRow(
          "Ходьба на месте|Marching in place",
          "02:00 · И в короткой|02:00 · Also in short",
          "PROG.practice.item",
          "first",
        ),
        editRow(
          "Наклоны в стороны|Side bends",
          "3 × 10 · И в короткой|3 × 10 · Also in short",
          "PROG.practice.item",
        ),
        editRow(
          "Растяжка бёдер|Hip stretch",
          "2 × 01:00 · И в короткой|2 × 01:00 · Also in short",
          "PROG.practice.item",
        ),
        editRow(
          "Спокойное дыхание|Calm breathing",
          "2 × 01:30 · И в короткой|2 × 01:30 · Also in short",
          "PROG.practice.item",
          "last",
        ),
        alt("Добавить пункт|Add item", "PROG.practice.new"),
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
  // An item opens in the same kind of sheet as an exercise of a program.
  const item = (title, name, load) =>
    sheet(
      "PROG.practice",
      title,
      field("Что сделать|What to do", name),
      // The short version can have a load of its own, like a phase of a program.
      choice("Полная/Короткая|Full/Short", 0),
      loadFields(load),
      go("Готово|Done", "PROG.practice"),
      ghost("Отмена|Cancel", "PROG.practice"),
    );
  const checks = (each) => [
    ["На каждую сторону|Each side", each],
    ["В короткой версии|In the short version", true],
  ];
  p(
    "item",
    "Пункт|Item",
    () =>
      item("Пункт|Item", "Наклоны в стороны|Side bends", {
        sets: "3",
        reps: "10",
        rest: "30",
        tip: "Тянитесь вверх, а не вперёд|Reach up, not forward",
        checks: checks(true),
      }),
    "PROG.practice",
  );
  p(
    "new",
    "Новый пункт|New item",
    () => item("Новый пункт|New item", "", { checks: checks(false) }),
    "PROG.practice",
  );
});
// What the card shows without opening the editor: exercises with the load of each phase.
const planned = {
  a: [
    ["Приседания|Squats", "3 × 10 · 12 кг|3 × 10 · 12 kg", "4 × 6–8 · 14 кг|4 × 6–8 · 14 kg"],
    ["Тяга гантели|Dumbbell row", "3 × 12 · 10 кг|3 × 12 · 10 kg", "4 × 8 · 12 кг|4 × 8 · 12 kg"],
    ["Отжимания|Push-ups", "2 × 8", "3 × 10"],
    ["Боковая планка|Side plank", "2 × 00:45", "2 × 01:00"],
  ],
  b: [
    ["Выпады|Lunges", "3 × 10 · 8 кг|3 × 10 · 8 kg", "4 × 8 · 10 кг|4 × 8 · 10 kg"],
    ["Жим|Press", "3 × 10 · 12 кг|3 × 10 · 12 kg", "4 × 6 · 14 кг|4 × 6 · 14 kg"],
    ["Мостик|Bridge", "2 × 12", "3 × 12"],
  ],
  full: [
    ["Ходьба на месте|Marching in place", "02:00"],
    ["Наклоны в стороны|Side bends", "3 × 10"],
    ["Растяжка бёдер|Hip stretch", "2 × 01:00"],
    ["Спокойное дыхание|Calm breathing", "2 × 01:30"],
  ],
  short: [
    ["Ходьба на месте|Marching in place", "02:00"],
    ["Наклоны в стороны|Side bends", "1 × 10"],
    ["Растяжка бёдер|Hip stretch", "1 × 01:00"],
    ["Спокойное дыхание|Calm breathing", "01:00"],
  ],
};
groupOf(20, "PROG.card", "PROG.list", (p) => {
  // Frequent actions are buttons, the rest waits under the dots in the bar.
  const manage = (edit) =>
    actions(
      go("Изменить|Edit", edit),
      alt("Расписание|Schedule", "PROG.card.days"),
    );
  const more = (to) => ({
    tools: () =>
      jump(DS.button("more", art.Ellipsis, "icon", t("Ещё|More")), to),
  });
  const menu = (card, name, shift) =>
    sheet(
      card,
      name,
      shift
        ? task(
            "Сдвинуть план|Shift plan",
            "Сейчас неделя 3|Now on week 3",
            "CAL.shift",
            "ArrowRight",
          )
        : "",
      task("Скачать|Download", "Файл JSON|JSON file", card, "Download"),
      task(
        "В архив|Archive",
        "История останется|Your history stays",
        "PROG.archive.confirm",
        "Archive",
      ),
      ghost("Отмена|Cancel", card),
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
        heading("Дни по очереди|Days in turn"),
        task("День A|Day A", "14 июня · 4 упражнения|June 14 · 4 exercises", "PROG.card.a"),
        task("День B|Day B", "16 июня · 3 упражнения|June 16 · 3 exercises", "PROG.card.b"),
      ) +
      task(
        "Статистика|Statistics",
        "Серия 5 · рекорд 8|Streak 5 · best 8",
        "CAL.stats",
        "ChartColumn",
      ) +
      manage("PROG.edit"),
    "PROG.list",
    more("PROG.card.menu"),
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
        heading("Что внутри|What’s inside"),
        task("Полная · 12 мин|Full · 12 min", "4 пункта|4 items", "PROG.card.full", "ListChecks"),
        task("Короткая · 5 мин|Short · 5 min", "4 пункта|4 items", "PROG.card.short", "ListChecks"),
      ) +
      task(
        "Статистика|Statistics",
        "9 из 11 дней|9 of 11 days",
        "CAL.stats",
        "ChartColumn",
      ) +
      manage("PROG.practice"),
    "PROG.list",
    more("PROG.card.practice.menu"),
  );
  p(
    "menu",
    "Ещё|More",
    () => menu("PROG.card", "Силовая|Strength", true),
    "PROG.card",
  );
  p(
    "practice.menu",
    "Ещё|More",
    () => menu("PROG.card.practice", "Зарядка|Morning routine", false),
    "PROG.card.practice",
  );
  const look = (card, title, key, phase = 0, chips = "") =>
    sheet(
      card,
      title,
      chips,
      ...planned[key].map((x) => row(x[0], x[1 + phase])),
      ghost("Закрыть|Close", card),
    );
  for (const [key, title] of [
    ["a", "День A|Day A"],
    ["b", "День B|Day B"],
  ])
    for (const phase of [0, 1])
      p(
        key + (phase ? ".next" : ""),
        title,
        () =>
          look(
            "PROG.card",
            title,
            key,
            phase,
            links(
              choice("Разгон/Сила|Build-up/Strength", phase),
              "PROG.card." + key,
              "PROG.card." + key + ".next",
            ),
          ),
        "PROG.card",
      );
  for (const [key, title] of [
    ["full", "Полная · 12 мин|Full · 12 min"],
    ["short", "Короткая · 5 мин|Short · 5 min"],
  ])
    p(key, title, () => look("PROG.card.practice", title, key), "PROG.card.practice");
  p(
    "days",
    "Расписание|Schedule",
    () =>
      sheet(
        "PROG.card",
        "Расписание|Schedule",
        field("Начало|Starts", "14.06.2027|06/14/2027"),
        h("week.days", t("Пн Вт Ср Чт Пт Сб Вс|Mo Tu We Th Fr Sa Su").split(" ")),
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
          field("Описание|Description") +
          field("Занятий в неделю|Sessions per week", "3") +
          heading("Фазы|Phases") +
          editRow(
            "Разгон|Build-up",
            "4 недели|4 weeks",
            "PROG.edit.phase",
            "first",
          ) +
          editRow(
            "Сила|Strength",
            "4 недели|4 weeks",
            "PROG.edit.phase",
            "last",
          ) +
          note("Последняя фаза повторяется.|The last phase repeats.") +
          alt("Добавить фазу|Add phase", "PROG.edit.phase"),
        heading("Дни по очереди|Days in turn") +
          editRow(
            "День A|Day A",
            "2 варианта · 4 упражнения|2 variants · 4 exercises",
            "PROG.edit.day",
            "first",
          ) +
          editRow(
            "День B|Day B",
            "1 вариант · 3 упражнения|1 variant · 3 exercises",
            "PROG.edit.day",
            "last",
          ) +
          alt("Добавить день|Add day", "PROG.edit.day") +
          note(
            "Записи прошлых занятий не изменятся.|Logged sessions stay as they are.",
          ),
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
        "План изменится|Your plan will move",
        "Следующим занятием станет день B вместо A. Прошлые записи не изменятся.|The next session becomes day B instead of A. Past records stay.",
        go("Сохранить|Save", "PROG.edit.saving"),
        ghost("Отмена|Cancel", "PROG.edit"),
      ),
    "PROG.edit",
  );
  p(
    "phase",
    "Фаза|Phase",
    () =>
      sheet(
        "PROG.edit",
        "Фаза|Phase",
        field("Название|Name", "Разгон|Build-up"),
        field("Недель|Weeks", "4"),
        field("Цель фазы|Goal", "Освоить технику|Learn the technique"),
        go("Готово|Done", "PROG.edit"),
        ghost("Отмена|Cancel", "PROG.edit"),
      ),
    "PROG.edit",
  );
  // A day is a part of the program: Back returns to the editor with the changes,
  // Save and Close work as in the editor.
  p(
    "day",
    "День A|Day A",
    () =>
      j(
        "editor",
        field("Название|Name", "День A|Day A") +
          field("Что тренирует|Focus", "Ноги и корпус|Legs and core") +
          heading("Варианты по неделям|Variants by week") +
          editRow(
            "Вариант 1|Variant 1",
            "Открыт · 4 упражнения|Open · 4 exercises",
            "PROG.edit.day",
            "first",
          ) +
          editRow(
            "Вариант 2|Variant 2",
            "4 упражнения|4 exercises",
            "PROG.edit.day",
            "last",
          ) +
          alt("Добавить вариант|Add variant", "PROG.edit.day") +
          heading("Разминка|Warm-up") +
          editRow("Ходьба|Walk", "02:00", "PROG.edit.load", "first") +
          editRow(
            "Вращения плеч|Shoulder circles",
            "01:00",
            "PROG.edit.load",
            "last",
          ) +
          alt("Добавить пункт|Add item", "PROG.edit.load"),
        heading("Упражнения варианта 1|Variant 1 exercises") +
          field("Название варианта|Variant name", "Вариант 1|Variant 1") +
          editRow(
            "Приседания|Squats",
            "3 × 10 · 12 кг|3 × 10 · 12 kg",
            "PROG.edit.load",
            "first",
          ) +
          editRow(
            "Тяга гантели|Dumbbell row",
            "3 × 12 · 10 кг|3 × 12 · 10 kg",
            "PROG.edit.load",
          ) +
          editRow("Отжимания|Push-ups", "2 × 8", "PROG.edit.load") +
          editRow(
            "Боковая планка|Side plank",
            "2 × 00:45",
            "PROG.edit.load",
            "last",
          ) +
          alt("Добавить упражнение|Add exercise", "PROG.edit.load"),
      ),
    "PROG.edit",
    { save: "PROG.edit.warning", leave: "PROG.confirm", part: true },
  );
  p(
    "load",
    "Упражнение|Exercise",
    () =>
      sheet(
        "PROG.edit.day",
        "Упражнение|Exercise",
        field("Название|Name", "Приседания|Squats"),
        choice("Разгон/Сила|Build-up/Strength", 1),
        loadFields({
          sets: "4",
          reps: "6–8",
          weight: "14",
          rest: "120",
          tip: "Держите спину прямо|Keep your back straight",
          checks: [["На каждую сторону|Each side", false]],
        }),
        go("Готово|Done", "PROG.edit.day"),
        ghost("Отмена|Cancel", "PROG.edit.day"),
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
    "menu",
    "Архив|Archive",
    () =>
      over(
        list,
        h(
          "sheet",
          t("Бег|Running"),
          task(
            "Статистика|Statistics",
            "Рекорд 9 занятий|Best: 9 sessions",
            "CAL.stats",
            "ChartColumn",
          ) +
            alt("Восстановить|Restore", "PROG.card.days") +
            alt("Начать с первой недели|Start over", "PROG.card.days") +
            alt("Скачать JSON|Download JSON") +
            del("Удалить навсегда|Delete permanently", "PROG.archive.delete") +
            ghost("Отмена|Cancel", "PROG.archive"),
        ),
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
        "PROG.list",
        "PROG.archive",
        "danger",
        list,
      ),
    "PROG.archive",
  );
});
