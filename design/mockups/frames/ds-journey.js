// The catalogue and every journey render these very same functions.
(() => {
  const h = DS.home;
  function add(key, title, render, sheet = 6) {
    library["journey." + key] = [
      sheet,
      title,
      (...args) =>
        render(...args).replace(/^<(\w+)/, '<$1 data-ds="journey.' + key + '"'),
    ];
  }
  const view = (key, ...args) => h("journey." + key, ...args);
  add(
    "rail",
    "Навигация раздела",
    (tone = "health", en = false) =>
      '<div class="jr-rail"><header>' +
      DS.brand() +
      "</header>" +
      [
        ["primary", "Сегодня", "Today", "House", "H1"],
        ["watchlist", "Киносписки", "Watchlists", "Clapperboard", "W1"],
        ["workouts", "Тренировки", "Workouts", "Dumbbell", "TRAIN.today"],
        ["health", "Здоровье", "Health", "Activity", "Z.weight"],
        ["", "Разделы", "Sections", "Inbox", "C1"],
        ["profile", "Профиль", "Profile", "UserRound", "PROFILE.root"],
      ]
        .map(([id, ru, eng, glyph, to]) =>
          h(
            "menu." + (id === tone ? "active" : "default"),
            en ? eng : ru,
            glyph,
          ).replace("<button", '<button data-jump="' + to + '"'),
        )
        .join("") +
      "</div>",
  );
  add(
    "bar",
    "Вложенный экран",
    (title = "Здоровье", back = "H1", close = "H1", en = false) =>
      '<header class="jr-bar">' +
      (back
        ? DS.button(
            "back",
            art.ArrowLeft,
            "icon",
            en ? "Back" : "Назад",
          ).replace("<button", '<button data-jump="' + back + '"')
        : "") +
      "<h1>" +
      title +
      "</h1>" +
      DS.button("close", art.X, "icon", en ? "Close" : "Закрыть").replace(
        "<button",
        '<button data-jump="' + close + '"',
      ) +
      "</header>",
  );
  add(
    "panel",
    "Группа действий",
    (content = DS.notice("Готово")) =>
      '<div class="jr-panel">' + content + "</div>",
  );
  add(
    "summary",
    "Сводка",
    (
      value = "72,4 кг",
      caption = "Сегодня",
      detail = "−1,2 кг",
      image = "Balance",
    ) =>
      '<div class="jr-summary"><div>' +
      (caption ? "<b>" + caption + "</b>" : "") +
      "<h2>" +
      value +
      "</h2><p>" +
      detail +
      "</p></div>" +
      drawHomeArt(image) +
      "</div>",
  );
  add(
    "row",
    "Значение",
    (name = "Подходы", value = "3 / 4") =>
      '<div class="jr-row"><span>' + name + "</span><b>" + value + "</b></div>",
  );
  add(
    "choices",
    "Варианты",
    (values = ["Пн", "Ср", "Пт"], selected = [0, 2]) =>
      '<div class="jr-choices">' +
      values.map((v, i) => DS.chip(v, selected.includes(i))).join("") +
      "</div>",
  );
  for (const on of [true, false]) {
    add(
      on ? "checked" : "set",
      on ? "Выполнено" : "Подход",
      (name = "Приседания", value = "10 × 12 кг") =>
        '<button class="jr-set" aria-pressed="' +
        on +
        '"><i>' +
        (on ? art.Check : "") +
        "</i><b>" +
        name +
        "</b><span>" +
        value +
        "</span></button>",
    );
  }
  add(
    "record",
    "Карточка фильма",
    (name = "Шарада", detail = "1963 · 1 / 2", text = "Комедия") =>
      '<div class="jr-record">' +
      h("poster.film", name) +
      "<div><b>" +
      detail +
      "</b><h2>" +
      name +
      "</h2><p>" +
      text +
      "</p></div></div>",
  );
  for (const mode of ["scale", "locked", "correct"]) {
    add(
      mode,
      { scale: "Оценка", locked: "Ответ · 500 мс", correct: "Исправление" }[
        mode
      ],
      (score = mode === "scale" ? 0 : 8, to = "") =>
        '<div class="jr-scale">' +
        Array.from(
          { length: 10 },
          (_, i) =>
            '<button style="--soft-score:var(--rating-' +
            (i + 1) +
            "-container);--soft-contrast:var(--on-rating-" +
            (i + 1) +
            "-container);--score:var(--rating-" +
            (i + 1) +
            ");--contrast:var(--on-rating-" +
            (i + 1) +
            ')" aria-pressed="' +
            (i + 1 === score) +
            '" ' +
            (mode === "locked"
              ? "disabled"
              : to
                ? 'data-jump="' + to + '"'
                : "") +
            ">" +
            (i + 1) +
            "</button>",
        ).join("") +
        "</div>",
      3,
    );
  }
  add(
    "progress",
    "Порог зачёта",
    (count = 6, en = false) =>
      '<div class="jr-progress"><b>' +
      count +
      " / 10</b><span>" +
      (en ? "7 sets to count" : "Для зачёта нужно 7 подходов") +
      '</span><div><i style="width:' +
      count * 10 +
      '%"></i></div></div>',
  );
  add(
    "clock",
    "Таймер",
    (time = "01:12", label = "Отдых", pct = 60) =>
      '<div class="jr-clock" style="--elapsed:' +
      pct +
      '%"><div><b>' +
      time +
      "</b>" +
      label +
      "</div></div>",
  );
  add(
    "week",
    "Неделя",
    (en = false) =>
      '<div class="jr-week">' +
      (en
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
      )
        .map(
          (day, i) =>
            '<button data-jump="CAL.day.' +
            (i ? "future" : "detail") +
            '"><b>' +
            day +
            " · " +
            (14 + i) +
            "</b><span>" +
            (en ? "Routine" : "Зарядка") +
            ([0, 2, 4].includes(i) ? (en ? " · Strength" : " · Силовая") : "") +
            "</span>" +
            art.ChevronRight +
            "</button>",
        )
        .join("") +
      "</div>",
  );
  add(
    "editor",
    "Редактор занятия",
    (general = view("row"), days = view("row")) =>
      '<div class="jr-editor">' +
      view("panel", general) +
      view("panel", days) +
      "</div>",
  );
  add(
    "sheet",
    "Нагрузка по фазам",
    (content = view("row")) =>
      '<div class="jr-sheet">' + view("panel", content) + "</div>",
  );
  add(
    "goalTrend",
    "Вес и цель",
    (labels, goal = "70 кг") =>
      '<div class="jr-goal">' +
      view("trend", labels).replace(
        "</svg>",
        '<path stroke-dasharray="5 4" d="M8 126h304"/></svg>',
      ) +
      "<b>" +
      goal +
      "</b></div>",
    11,
  );
  add(
    "calendar",
    "Месяц",
    // June 2027 starts on a Tuesday.
    (days = "Пн Вт Ср Чт Пт Сб Вс") =>
      '<div class="jr-month">' +
      days
        .split(" ")
        .map((x) => "<small>" + x + "</small>")
        .join("") +
      Array.from(
        { length: 30 },
        (_, i) =>
          '<button data-jump="CAL.day.' +
          (i > 13 ? "future" : i === 12 ? "missed" : "detail") +
          '" class="' +
          (i === 13
            ? "current"
            : [1, 3, 6, 8, 10].includes(i)
              ? "done"
              : i === 12
                ? "miss"
                : "") +
          '">' +
          (i + 1) +
          "</button>",
      ).join("") +
      "</div>",
  );
  add(
    "period",
    "Листание календаря",
    (title = "Июнь 2027", before = "Предыдущий", after = "Следующий") =>
      '<div class="jr-period">' +
      DS.button("before", art.ArrowLeft, "icon", before) +
      "<b>" +
      title +
      "</b>" +
      DS.button("after", art.ArrowRight, "icon", after) +
      "</div>",
  );
  add(
    "legend",
    "Обозначения календаря",
    (done = "Зачтено", miss = "Пропуск", today = "Сегодня") =>
      '<div class="jr-legend"><span class="done">' +
      done +
      '</span><span class="miss">' +
      miss +
      '</span><span class="current">' +
      today +
      "</span></div>",
  );
  add(
    "label",
    "Метка списка",
    (name = "На вечер", detail = "7 записей", color = "red") =>
      '<button class="jr-label"><span class="ds-chip" style="background:var(--label-' +
      color +
      "-container);color:var(--on-label-" +
      color +
      '-container)">' +
      name +
      "</span><small>" +
      detail +
      "</small>" +
      art.ChevronRight +
      "</button>",
  );
  add(
    "trend",
    "Вес по дням",
    (labels = ["1 июн", "7 июн", "14 июн"]) =>
      '<div class="jr-plot"><svg viewBox="0 0 320 132" fill="none" stroke="currentColor"><path opacity=".24" d="M8 20h304M8 66h304M8 112h304"/><path d="M8 20L60 44L112 38L164 72L216 60L268 92L312 110V128H8Z" fill="currentColor" opacity=".12"/><path d="M8 20L60 44L112 38L164 72L216 60L268 92L312 110" stroke-width="3"/><circle cx="312" cy="110" r="5" fill="currentColor"/></svg><div>' +
      labels.map((x) => "<small>" + x + "</small>").join("") +
      "</div></div>",
    11,
  );
  add(
    "columns",
    "Занятия по неделям",
    () =>
      '<div class="jr-cols">' +
      [2, 3, 1, 3]
        .map(
          (n, i) =>
            "<div><b>" +
            n +
            '</b><i style="height:' +
            n * 32 +
            'px"></i><small>0' +
            (i + 1) +
            "</small></div>",
        )
        .join("") +
      "</div>",
    11,
  );
  add(
    "actions",
    "Действия",
    (content = h("action.workouts")) =>
      '<div class="jr-actions">' + content + "</div>",
  );
  add(
    "layout",
    "Содержимое раздела",
    (body = view("panel"), rail = "", bar = view("bar"), tone = "health") =>
      '<div class="jr-layout ' +
      tone +
      '">' +
      rail +
      '<div class="jr-main">' +
      bar +
      '<div class="jr-content">' +
      body +
      "</div></div></div>",
  );
})();
library["journey.palette"] = [
  3,
  "Цвет метки",
  () =>
    '<div data-ds="journey.palette" class="jr-choices">' +
    [
      "gray",
      "red",
      "orange",
      "yellow",
      "green",
      "teal",
      "blue",
      "purple",
      "pink",
    ]
      .map(
        (color, i) =>
          '<button class="ds-chip" aria-label="' +
          color +
          '" aria-pressed="' +
          (i === 1) +
          '" style="width:32px;background:var(--label-' +
          color +
          "-container);color:var(--on-label-" +
          color +
          '-container)">' +
          (i === 1 ? art.Check : "") +
          "</button>",
      )
      .join("") +
    "</div>",
];
