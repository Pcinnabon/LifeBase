(() => {
  function add(key, title, fn, sheet = 10) {
    library[key] = [
      sheet,
      title,
      (...args) => fn(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ];
  }
  add(
    "notice.health",
    "Здоровье · включение",
    (text = "Запись веса автоматически включает «Здоровье».") =>
      '<aside role="status" class="health sc-note">' + text + "</aside>",
    8,
  );
  add(
    "badge.trial",
    "Пометка раздела в тестовом режиме",
    (text = "Тестовый режим") => '<em class="sc-trial expenses">' + text + "</em>",
  );
  for (const [tone, glyph, name] of [
    ["workouts", "Dumbbell", "Тренировки"],
    ["watchlist", "Clapperboard", "Киносписки"],
    ["health", "Activity", "Здоровье"],
    ["expenses", "Wallet", "Траты"],
    ["storage", "Refrigerator", "Дом и кухня"],
    ["personal", "ListTodo", "Личные дела"],
  ]) {
    for (const mode of ["enabled", "available"]) {
      add(
        mode + "." + tone,
        name + " · " + mode,
        (
          title = name,
          detail = "Открыть раздел",
          action = "Включить",
          more = "Отключить",
          error = "",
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
              ? (error ? DS.home("text.error", error) : "") +
                DS.button("enable" + tone, action, "soft", "", tone)
              : DS.button(
                  "off" + tone,
                  art.Ellipsis,
                  "icon",
                  more + " · " + title.replace(/<.*/, "").trim(),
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
    (days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]) =>
      '<div class="sc-days">' +
      days
        .map((d, i) => DS.option("day" + i, d, [0, 2, 4].includes(i), false))
        .join("") +
      "</div>",
    2,
  );
})();
