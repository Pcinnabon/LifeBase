// Shared variants and their live catalogue examples.
DS.home = (key, ...args) => library[key][2](...args);
(() => {
  const add = (key, title, fn, sheet = 6) =>
    (library[key] = [
      sheet,
      title,
      (...args) => fn(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ]);
  const h = DS.home,
    icon = (key, label) => DS.button("h" + key, art[key], "icon", label);
  for (const active of [true, false]) {
    const state = active ? "active" : "default";
    add(
      "menu." + state,
      "Раздел меню",
      (name = "Сегодня", symbol = "House", tone = "") =>
        `<button class="hm-menu ${tone}" aria-current="${active ? "page" : "false"}">${art[symbol]}${name}</button>`,
    );
    add(
      "tab." + state,
      "Нижняя вкладка",
      (name = "Сегодня", symbol = "House") =>
        `<button class="hm-tab" aria-label="${name}" aria-current="${active ? "page" : "false"}">${art[symbol]}</button>`,
    );
  }
  add(
    "bar.bottom",
    "Нижняя панель",
    (home = "Сегодня", sections = "Разделы", catalog = false) =>
      '<nav class="hm-bottom">' +
      h(catalog ? "tab.default" : "tab.active", home) +
      h(catalog ? "tab.active" : "tab.default", sections, "Inbox") +
      "</nav>",
  );
  add(
    "poster.film",
    "Постер · фильм",
    (name = "Дальний берег") =>
      '<span class="hm-poster" aria-hidden="true">' + name + "</span>",
    10,
  );
  add(
    "hero.film",
    "Продолжить просмотр · фильм",
    (
      category = "Продолжим просмотр?",
      title = "Дальний берег",
      detail = "Фильм · 2025",
      action = "Открыть",
    ) =>
      '<div class="hm-hero watchlist"><div class="hm-film">' +
      h("poster.film", title) +
      '<div><div class="hm-category">' +
      art.Clapperboard +
      category +
      "</div><h2>" +
      title +
      "</h2><p>" +
      detail +
      '</p></div></div><div class="hm-actions">' +
      h("action.watchlist", action, "film") +
      "</div></div>",
    10,
  );
  add(
    "task.film",
    "Продолжить просмотр · строка",
    (title = "Продолжим просмотр?", detail = "Дальний берег · Сезон 2 · Серия 4") =>
      '<button class="hm-item hm-watch watchlist">' +
      h("poster.film", "") +
      "<span>" +
      title +
      "<small>" +
      detail +
      "</small></span>" +
      art.ChevronRight +
      "</button>",
    10,
  );
  // Two reasons are enough: one the member could not help, one they chose.
  DS.skipReasons = (en) =>
    en
      ? [
          ["I can’t", "Sick, away or busy. Left out of statistics, the streak stays."],
          ["I don’t feel like it", "Counts as a missed day, the streak starts over."],
        ]
      : [
          ["Не могу", "Болезнь, поездка, срочные дела. Не портит статистику и серию."],
          ["Не хочу", "Засчитается как пропуск, серия начнётся заново."],
        ];

  add(
    "reasons",
    "Причина пропуска",
    (en = false, to = "") =>
      '<div class="ds-choices workouts">' +
      DS.skipReasons(en)
        .map(([name, detail], i) =>
          DS.choice("reason" + i, name, false, detail).replace(
            "<button",
            to ? '<button data-jump="' + to + '"' : "<button",
          ),
        )
        .join("") +
      "</div>",
    4,
  );
  add(
    "dialog.invite",
    "Приглашение в киносписок",
    (
      title = "«Вечер кино»",
      who = "Мира приглашает вас в киносписок",
      detail = "Участники увидят ваше имя, никнейм, аватар и оценки.",
      buttons = DS.button("join", "Присоединиться", "primary") +
        DS.button("later", "Не сейчас", "ghost"),
      avatar = 4,
    ) =>
      '<dialog class="hm-invite watchlist" aria-labelledby="question"' +
      (location.pathname.endsWith("components.html") ? " open" : "") +
      ">" +
      (avatar
        ? '<img alt="" src="../../../web/public/avatars/avatar_0' + avatar + '.svg">'
        : "<i>" + art.Mail + "</i>") +
      '<h1 id="question" tabindex="-1">' +
      title +
      "</h1>" +
      (who ? "<b>" + who + "</b>" : "") +
      (detail ? "<p>" + detail + "</p>" : "") +
      buttons +
      "</dialog>",
    4,
  );
  for (const tone of ["workouts", "watchlist", "health", "expenses", "storage", "personal", "primary"]) {
    const name = {
      workouts: "Тренировки",
      watchlist: "Киносписки",
      health: "Здоровье",
      expenses: "Траты",
      storage: "Дом и кухня",
      personal: "Личные дела",
      primary: "Приглашение",
    }[tone];
    const symbol = {
      workouts: "Dumbbell",
      watchlist: "Clapperboard",
      health: "Scale",
      expenses: "Wallet",
      storage: "Refrigerator",
      personal: "ListTodo",
      primary: "Mail",
    }[tone];
    add(
      "task." + tone,
      name,
      (title = name, detail = "Открыть", glyph = symbol) =>
        `<button class="hm-item ${tone}"><i>${art[glyph]}</i><span>${title}<small>${detail}</small></span>${art.ChevronRight}</button>`,
      10,
    );
    for (const inverted of [false, true]) {
      const key = "action." + tone + (inverted ? "Soft" : "");
      add(
        key,
        name + " · действие",
        (
          label = tone === "workouts" && inverted ? "Пропустить" : "Начать",
          id = "example" + key,
        ) =>
          `<button id="${id}" class="hm-action ${tone} ${inverted ? "softTone" : ""}">${label}</button>`,
        2,
      );
    }
    for (const skippable of tone === "workouts" ? [true, false] : [false])
      add(
        "hero." + tone + (skippable ? "Plan" : ""),
        name + " · главная задача",
        (
          category = name,
          title = "Задача на сегодня",
          detail = "Подробности",
          action = "Открыть",
          skip = skippable ? "Пропустить" : "",
          more = "Ещё",
          glyph = symbol,
        ) =>
          `<div class="hm-hero ${tone}"><div class="hm-category">${art[glyph]}${category}${skip ? '<div class="hm-more">' + icon("Ellipsis", more) + "</div>" : ""}</div><h2>${title}</h2><p>${detail}</p><div class="hm-actions">${h("action." + tone, action, "go")}${skip ? h("action." + tone + "Soft", skip, "skip") : ""}</div></div>`,
        10,
      );
  }
  add(
    "group.title",
    "Заголовок группы",
    (title = "События") => '<h2 class="hm-title">' + title + "</h2>",
    0,
  );
  add(
    "event",
    "Событие ленты",
    (
      glyph = "ListPlus",
      title = "Дальний берег",
      detail = "Добавлено в список",
      time = "12:30",
    ) =>
      `<button class="hm-event watchlist"><i>${art[glyph]}</i><span>${title}<small>${detail}</small></span><time>${time}</time></button>`,
    10,
  );
  add(
    "sort.disabled",
    "Недоступное перемещение",
    (k = "ChevronUp", label = "Выше", id = "disabledMove") =>
      DS.button(id, art[k], "icon", label).replace(
        'data-ds="button.icon"',
        "disabled",
      ),
    10,
  );
  for (const mode of ["first", "middle", "last", "drag"]) {
    add(
      "sort." + mode,
      "Порядок · " + mode,
      (
        title = "Силовая",
        detail = "Программа",
        up = "Выше",
        down = "Ниже",
        move = "Перетащить",
      ) =>
        `<div class="hm-sort workouts ${mode}"><span aria-label="${move}" role="img">${art.GripVertical}</span><b>${title}<small>${detail}</small></b>${["ChevronUp", "ChevronDown"].map((k, i) => (mode === (i ? "last" : "first") ? h("sort.disabled", k, (i ? down : up) + " · " + title, mode + k) : DS.button(mode + k, art[k], "icon", (i ? down : up) + " · " + title))).join("")}</div>`,
      10,
    );
  }
  for (const glyph of [
    "CircleCheck",
    "CircleAlert",
    "Inbox",
    "WifiOff",
    "Friends",
    "MovieNight",
    "Tickets",
  ]) {
    add(
      "summary." + glyph,
      "Сводка · " + glyph,
      (
        title = (homeArt[glyph] || scenes[glyph])[0],
        detail = "",
        action = "",
      ) =>
        `<div class="hm-summary">${drawScene(glyph)}<h2>${title}</h2><p>${detail}</p>${action}</div>`,
      8,
    );
  }
  add(
    "summary.line",
    "Завтра",
    (title = "Зарядка", n = 1) =>
      '<div class="hm-line workouts"><b>' + n + "</b>" + title + "</div>",
    8,
  );
  add(
    "task.loading",
    "Загрузка",
    () => '<div class="ds-skeleton" aria-busy="true"><b></b></div>',
    8,
  );
  add(
    "dialog.options",
    "Выбор действия",
    (
      title = "Выберите вариант",
      buttons = DS.button("sampleoption", "Закрыть", "soft"),
    ) =>
      '<dialog aria-labelledby="question" ' +
      (location.pathname.endsWith("components.html") ? "open" : "") +
      '><h1 id="question" tabindex="-1">' +
      title +
      "</h1>" +
      buttons +
      "</dialog>",
    4,
  );
})();
