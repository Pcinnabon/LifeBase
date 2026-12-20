(() => {
  const h = DS.home;
  function add(key, title, fn, sheet = 10) {
    library[key] = [
      sheet,
      title,
      (...args) => fn(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ];
  }
  add(
    "bar.catalog",
    "Разделы · вкладки",
    (a = "Сегодня", b = "Разделы") =>
      '<nav class="hm-bottom">' +
      h("tab.default", a) +
      h("tab.active", b, "Inbox") +
      "</nav>",
    6,
  );
  add(
    "notice.health",
    "Здоровье · включение",
    (text = "Запись веса автоматически включает «Здоровье».") =>
      '<aside role="status" class="health sc-note">' + text + "</aside>",
    8,
  );
  add(
    "pending.health",
    "Здоровье · сохранение",
    (label = "Сохраняем…") =>
      '<button class="sc-start health" id="next" disabled aria-busy="true">' +
      label +
      "</button>",
    8,
  );
  add(
    "action.disable",
    "Отключить",
    (label = "Отключить") =>
      '<button id="disableSection" class="primary">' + label + "</button>",
    2,
  );
  for (const [tone, glyph, name] of [
    ["workouts", "Dumbbell", "Тренировки"],
    ["watchlist", "Clapperboard", "Фильмы"],
    ["health", "Activity", "Здоровье"],
  ]) {
    add(
      "start." + tone,
      name + " · основное действие",
      (label = "Включить", id = "enable" + tone) =>
        '<button class="sc-start ' +
        tone +
        '" id="' +
        id +
        '">' +
        label +
        "</button>",
      2,
    );
    for (const mode of ["enabled", "available", "resume"]) {
      add(
        mode + "." + tone,
        name + " · " + mode,
        (
          title = name,
          detail = "Открыть раздел",
          action = "Включить",
          more = "Отключить",
        ) => {
          const available = mode === "available";
          const tag = available ? "div" : "button";
          return (
            '<article class="sc-card ' +
            tone +
            '"><' +
            tag +
            ' class="hm-item" id="open' +
            tone +
            '"><i>' +
            art[glyph] +
            "</i><span>" +
            title +
            "<small>" +
            detail +
            "</small></span></" +
            tag +
            ">" +
            (available
              ? h("start." + tone, action)
              : DS.button(
                  "off" + tone,
                  art.Ellipsis,
                  "icon",
                  more + " · " + title,
                )) +
            "</article>"
          );
        },
      );
    }
  }
  add(
    "week.days",
    "Дни занятий",
    (
      days = [
        "Пн",
        "Вт",
        "Ср",
        "Чт",
        "Пт",
        "Сб",
        "Вс",
      ],
    ) =>
      '<div class="sc-days">' +
      days
        .map((d, i) => DS.option("day" + i, d, [0, 2, 4].includes(i)))
        .join("") +
      "</div>",
    2,
  );
})();
library["summary.MovieNight"] = [
  8,
  "Первый список",
  (a = "Первый киносписок", b = "Создайте свой список") =>
    '<div class="hm-summary" data-ds="summary.MovieNight">' +
    drawHomeArt("MovieNight") +
    "<h2>" +
    a +
    "</h2><p>" +
    b +
    "</p></div>",
];

for (const [tone, glyph, title] of [
  ["health", "Activity", "Здоровье"],
  ["watchlist", "Clapperboard", "Фильмы"],
]) {
  library["menu." + tone] = [
    6,
    title + " · активный раздел",
    (label = title) =>
      '<button data-ds="menu.' +
      tone +
      '" class="hm-menu ' +
      tone +
      '" aria-current="page">' +
      art[glyph] +
      label +
      "</button>",
  ];
}
