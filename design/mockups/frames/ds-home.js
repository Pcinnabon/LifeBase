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
      (name = "Сегодня", symbol = "House") =>
        `<button class="hm-menu" aria-current="${active ? "page" : "false"}">${art[symbol]}${name}</button>`,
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
    (home = "Сегодня", sections = "Разделы") =>
      '<nav class="hm-bottom">' +
      h("tab.active", home) +
      h("tab.default", sections, "Inbox") +
      "</nav>",
  );
  add(
    "profile.avatar",
    "Профиль",
    (label = "Профиль") =>
      '<button class="hm-avatar" aria-label="' +
      label +
      '">' +
      art.UserRound +
      "</button>",
  );
  for (const type of [
    "workouts",
    "watchlist",
    "health",
    "compact",
    "section",
  ]) {
    add(
      "bar." + type,
      "Шапка · " + type,
      (
        title = "Сегодня",
        back = "Назад",
        close = "Закрыть",
        profile = "Профиль",
        theme = "Тема",
        dark = document.documentElement.className === "dark",
      ) =>
        '<header class="hm-bar ' +
        (["compact", "section"].includes(type) ? "" : "expanded ") +
        type +
        '">' +
        (type === "section" ? icon("ArrowLeft", back) : "") +
        "<h1>" +
        title +
        "</h1>" +
        (type === "section"
          ? icon("X", close)
          : '<div class="hm-theme">' +
            icon(dark ? "Sun" : "Moon", theme) +
            "</div>" +
            h("profile.avatar", profile)) +
        "</header>",
    );
  }
  add(
    "menu.workouts",
    "Активный раздел тренировок",
    (name = "Тренировки") =>
      '<button class="hm-menu workouts" aria-current="page">' +
      art.Dumbbell +
      name +
      "</button>",
  );
  add(
    "notice.workouts",
    "Тренировки · подтверждение",
    (text = "Порядок сохранён") =>
      '<aside class="workouts">' + text + "</aside>",
    8,
  );
  add(
    "action.save",
    "Тренировки · сохранить",
    (text = "Сохранить", id = "save") =>
      '<button class="hm-save workouts" id="' + id + '">' + text + "</button>",
    2,
  );
  add(
    "action.cancel",
    "Тренировки · отменить",
    (text = "Отмена", id = "cancel") =>
      '<button class="hm-cancel workouts" id="' +
      id +
      '">' +
      text +
      "</button>",
    2,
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
  for (const tone of ["workouts", "watchlist", "health", "primary"]) {
    const name = {
      workouts: "Тренировки",
      watchlist: "Киносписки",
      health: "Здоровье",
      primary: "Приглашение",
    }[tone];
    const symbol = {
      workouts: "Dumbbell",
      watchlist: "Clapperboard",
      health: "Scale",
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
          label = tone === "workouts" && inverted
            ? "Пропустить"
            : "Начать",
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
  for (const glyph of [
    "ListPlus",
    "Star",
    "CircleCheck",
    "Play",
    "CheckCheck",
  ]) {
    add(
      "event." + glyph,
      "Лента · " + glyph,
      (
        title = "Дальний берег",
        detail = "Добавлено в список",
        time = "12:30",
      ) =>
        `<button class="hm-event watchlist"><i>${art[glyph]}</i><span>${title}<small>${detail}</small></span><time>${time}</time></button>`,
      10,
    );
  }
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
  for (const glyph of ["CircleCheck", "CircleAlert", "Inbox", "WifiOff"]) {
    add(
      "summary." + glyph,
      "Сводка · " + glyph,
      (title = "На сегодня всё", detail = "Задач нет") =>
        `<div class="hm-summary">${drawHomeArt(glyph)}<h2>${title}</h2><p>${detail}</p></div>`,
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
    () => '<div class="hm-load" aria-busy="true"><div></div><div></div></div>',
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
