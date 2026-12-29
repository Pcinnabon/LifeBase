// Reminders of every section: a row and a main task on Today, their menu, and the settings
// in the profile. Loaded after ds-app.js.
(() => {
  const h = DS.home;
  const add = (key, title, view, sheet = 10) =>
    (library[key] = [
      sheet,
      title,
      (...args) =>
        view(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ]);
  const svg = (paths) =>
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths +
    "</svg>";
  art.Bell = svg(
    '<path d="M6 9a6 6 0 0 1 12 0c0 6 3 7 3 8H3c0-1 3-2 3-8M10 21h4"/>',
  );
  art.BellOff = svg(
    '<path d="M8 4.5A6 6 0 0 1 18 9c0 2.5.5 4.2 1.2 5.4M6.5 7A7 7 0 0 0 6 9c0 6-3 7-3 8h14M10 21h4M3 3l18 18"/>',
  );
  art.SkipForward = svg('<path d="m5 5 10 7-10 7zM19 5v14"/>');

  // The dots stand beside the row, not inside it: they are a button of their own.
  add(
    "reminder.row",
    "Напоминание · строка",
    (
      tone = "health",
      title = "Записать вес",
      detail = "Последняя запись вчера",
      glyph,
      more = "Действия",
      to = "",
      menu = "",
    ) =>
      '<div class="rm-row ' +
      tone +
      '">' +
      (glyph === "poster"
        ? h("task.film", title, detail)
        : h("task." + tone, title, detail, glyph)
      )
        .replace(art.ChevronRight, "")
        .replace("<button", to ? '<button data-preview="' + to + '"' : "<button") +
      DS.button("more", art.Ellipsis, "icon", more + " · " + title)
        .replace(' id="more"', "")
        .replace("<button", menu ? '<button data-preview="' + menu + '"' : "<button") +
      "</div>",
  );
  // More than three wait behind this button.
  add(
    "reminder.rest",
    "Остальные напоминания",
    (label = "Ещё 2") => DS.button("rest", label, "soft"),
  );
  // The film as the main task has the dots and "Not now" like the others.
  add(
    "reminder.film",
    "Продолжить просмотр · главное напоминание",
    (category, title, detail, action, later = "Не сейчас", more = "Действия") =>
      h("hero.film", category, title, detail, action)
        .replace(' data-ds="hero.film"', "")
        .replace(
          /(<div class="hm-category">.*?)<\/div><h2>/,
          '$1<div class="hm-more">' +
            DS.button("hEllipsis", art.Ellipsis, "icon", more) +
            "</div></div><h2>",
        )
        .replace(
          /<\/div><\/div>$/,
          h("action.watchlistSoft", later, "skip") + "</div></div>",
        ),
  );
  add(
    "reminder.menu",
    "Действия с напоминанием",
    (tone = "health", rows = [["CalendarDays", "Напомнить завтра", "Вернётся 15 июня"]]) =>
      '<div class="rm-menu ' +
      tone +
      '">' +
      rows
        .map(([glyph, title, detail, to]) =>
          h("task." + tone, title, detail, glyph)
            .replace(art.ChevronRight, "")
            .replace("<button", to ? '<button data-preview="' + to + '"' : "<button"),
        )
        .join("") +
      "</div>",
    4,
  );
  for (const on of [true, false])
    add(
      "switch." + (on ? "on" : "off"),
      "Переключатель · " + (on ? "включён" : "выключен"),
      (label = "Вес", disabled = false) =>
        '<button class="rm-switch" role="switch" aria-checked="' +
        on +
        '" aria-label="' +
        label +
        '"' +
        (disabled ? " disabled" : "") +
        "><i></i></button>",
      2,
    );
  // The name opens the settings, the switch works at once. Off, there is nothing to set.
  add(
    "reminder.setting",
    "Настройка напоминания",
    (
      tone = "health",
      glyph = "Scale",
      title = "Вес",
      rule = "Каждый день",
      detail = "Здоровье · Высокая важность",
      on = true,
      disabled = false,
      to = "",
    ) =>
      '<div class="rm-setting ' +
      tone +
      '"><' +
      (on && !disabled ? 'button class="rm-open"' : 'div class="rm-open"') +
      (to ? ' data-preview="' + to + '"' : "") +
      "><i>" +
      art[glyph] +
      "</i><span>" +
      title +
      "<small>" +
      rule +
      "</small>" +
      (detail ? "<small>" + detail + "</small>" : "") +
      "</span></" +
      (on && !disabled ? "button" : "div") +
      ">" +
      h("switch." + (on ? "on" : "off"), title, disabled) +
      "</div>",
    6,
  );
  add(
    "reminder.group",
    "Группа напоминаний",
    (title = "По расписанию", detail = "Приходят в свой день.") =>
      '<div class="rm-group pf-heading"><h2>' +
      title +
      "</h2><p>" +
      detail +
      "</p></div>",
    0,
  );
  // One question of the settings with its options and what follows from the answer.
  add(
    "reminder.question",
    "Вопрос настройки",
    (title = "Как часто", options = ["День", "Неделя"], on = 0, hint = "") =>
      '<div class="rm-question"><b>' +
      title +
      '</b><div class="group" role="group" aria-label="' +
      title +
      '">' +
      options
        .map((label, i) => DS.option("rm" + title.length + i, label, i === on, options.length < 4))
        .join("") +
      "</div>" +
      (hint ? "<p>" + hint + "</p>" : "") +
      "</div>",
    9,
  );
  // Only for a reminder that was changed. It says what will come back.
  add(
    "reminder.reset",
    "Вернуть базовые настройки",
    (label = "Вернуть базовые настройки", detail = "Каждый день, высокая важность") =>
      '<button class="rm-reset">' +
      art.Undo +
      "<span>" +
      label +
      "<small>" +
      detail +
      "</small></span></button>",
    2,
  );
  // More options than one line holds: they wrap.
  add(
    "reminder.days",
    "Срок после события",
    (
      title = "Напомнить, если этого не было",
      options = ["3 дня", "7 дней", "14 дней", "30 дней", "Свой срок"],
      on = 1,
      hint = "",
    ) =>
      '<div class="rm-question"><b>' +
      title +
      '</b><div class="rm-chips">' +
      options.map((label, i) => DS.chip(label, i === on)).join("") +
      "</div>" +
      (hint ? "<p>" + hint + "</p>" : "") +
      "</div>",
    9,
  );
})();
