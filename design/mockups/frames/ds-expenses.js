// Expenses: rows with money, the band of questions and the parts of a statement.
// Loaded after ds-app.js and ds-reminders.js, which brings the switch.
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
  Object.assign(art, {
    Cart: svg(
      '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
    ),
    Coffee: svg(
      '<path d="M10 2v2m4-2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    ),
    Fuel: svg(
      '<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18m10-9h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/>',
    ),
    Store: svg('<path d="M4 9v11h16V9M2 9l3-6h14l3 6a3 3 0 0 1-5 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-5-2M9 20v-5h6v5"/>'),
    Package: svg('<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.500 4.500l9 5"/>'),
    Gift: svg('<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8c-6 0-6-6-3-6 2 0 3 6 3 6s1-6 3-6c3 0 3 6-3 6"/>'),
    Heart: svg('<path d="M12 21 4 13C-1 7 7 1 12 7c5-6 13 0 8 6z"/>'),
    Shapes: svg('<path d="m8 3 5 8H3zM14 14h7v7h-7z"/><circle cx="7" cy="17.500" r="3.500"/>'),
    Book: svg('<path d="M12 7v14M3 18V4h6a3 3 0 0 1 3 3 3 3 0 0 1 3-3h6v14h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3zM15 9l2 2 3-3"/>'),
    Camera: svg('<path d="M8 5l2-2h4l2 2h5v15H3V5z"/><circle cx="12" cy="12.500" r="3.500"/>'),
    ScanQr: svg('<path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M7 7h4v4H7zM14 7h3v3M7 14v3h3M14 14h3v3h-3z"/>'),
    ImageUp: svg('<path d="M21 12v9H3V3h9M3 17l5-5 8 9M18 9V2m-3 3 3-3 3 3"/>'),
    Link: svg('<path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8"/>'),
    Swap: svg('<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>'),
    FileUp: svg('<path d="M14 3H6v18h12V7zM14 3v4h4M12 17v-6m-3 3 3-3 3 3"/>'),
    FileCheck: svg('<path d="M14 3H6v18h12V7zM14 3v4h4m-9 7 2 2 4-4"/>'),
  });
  const to = (id) => (id ? ' data-jump="' + id + '"' : "");
  const sum = (value) =>
    '<b class="ex-sum' + (/^\+/.test(value) ? " in" : "") + '">' + value + "</b>";

  add(
    "expense.ask",
    "Вопросы о новых операциях",
    (
      title = "4 вопроса о новых операциях",
      detail = "Ответите один раз, дальше я запомню.",
      action = "Ответить",
      next = "",
      tone = "expenses",
    ) =>
      '<section class="ex-ask ' +
      tone +
      '"><p>' +
      title +
      "<small>" +
      detail +
      "</small></p>" +
      DS.button("ask", action, "primary").replace("<button", "<button" + to(next)) +
      "</section>",
  );
  add(
    "expense.category",
    "Категория и её лимит",
    (
      glyph = "Cart",
      name = "Продукты",
      value = "98 400 ₸",
      detail = "Осталось 21 600 ₸ из 120 000 ₸",
      share = 82,
      over = false,
    ) =>
      '<button class="hm-item ex-row expenses' +
      (over ? " over" : "") +
      '"><i>' +
      art[glyph] +
      "</i><span>" +
      name +
      "<small>" +
      detail +
      '</small><span class="ex-meter"><b style="width:' +
      share +
      '%"></b></span></span>' +
      sum(value) +
      "</button>",
  );
  // The same row for a transaction and for an uploaded statement.
  for (const [key, title] of [
    ["move", "Операция"],
    ["statement", "Загруженная выписка"],
  ])
    add(
      "expense." + key,
      title,
      (
        name = key === "move" ? "Зелёная лавка" : "Май 2027",
        detail = key === "move" ? "12 мая · Продукты" : "Freedom · •• 4412",
        value = key === "move" ? "−11 780 ₸" : "42 операции",
        next = "",
      ) =>
        '<button class="hm-item jr-line ex-row"' +
        to(next) +
        "><span>" +
        name +
        "<small>" +
        detail +
        "</small></span>" +
        sum(value) +
        (key === "statement" ? art.ChevronRight : "") +
        "</button>",
    );
  add(
    "expense.operation",
    "Операция со значком категории",
    (
      glyph = "Cart",
      name = "Зелёная лавка",
      detail = "Продукты · 9 товаров",
      value = "−4 260 ₸",
      next = "",
    ) =>
      '<button class="hm-item ex-row expenses"' +
      to(next) +
      "><i>" +
      art[glyph] +
      "</i><span>" +
      name +
      (detail ? "<small>" + detail + "</small>" : "") +
      "</span>" +
      (value ? sum(value) : art.ChevronRight) +
      "</button>",
  );
  add(
    "expense.search",
    "Поиск на странице",
    (label = "Найти операцию или товар", value = "") =>
      '<label class="ex-search">' +
      art.Search +
      '<input type="search" readonly aria-label="' +
      label +
      '" placeholder="' +
      label +
      '" value="' +
      value +
      '"></label>',
    2,
  );
  add(
    "expense.suggest",
    "Поле с подсказками",
    (field = DS.field("where", "Где", 200), names = ["Зелёная лавка"], hint = "") =>
      '<div class="ex-suggest">' +
      field +
      (names.length
        ? '<div role="listbox">' +
          names.map((name) => '<button role="option">' + name + "</button>").join("") +
          "</div>"
        : "") +
      (hint ? "<p>" + hint + "</p>" : "") +
      "</div>",
    2,
  );
  // One camera for every code: the QR code of a receipt, the bar code of a package.
  add(
    "expense.camera",
    "Картинка с камеры",
    (label = "Картинка с камеры", code = "qr") =>
      '<div class="ex-camera ' + code + '" role="img" aria-label="' + label + '"><i></i></div>',
  );
  // What an assistant has read, a receipt or a recipe: the tick takes it, the row opens it.
  add(
    "expense.read",
    "Прочитанный чек",
    (
      name = "Зелёная лавка",
      detail = "12 июня · Продукты · 9 товаров",
      value = "−4 260 ₸",
      on = true,
      wrong = "",
      note = "",
      next = "",
      tone = "expenses",
    ) =>
      '<div class="ex-read ' +
      tone +
      '"><button class="ex-tick" role="checkbox" aria-checked="' +
      on +
      '" aria-label="' +
      name +
      '"><i>' +
      (on ? art.Check : "") +
      '</i></button><button class="ex-open"' +
      to(next) +
      "><span>" +
      name +
      "<small>" +
      detail +
      "</small>" +
      (wrong ? '<small class="wrong">' + wrong + "</small>" : "") +
      (note ? '<small class="note">' + note + "</small>" : "") +
      "</span>" +
      (value ? sum(value) : "") +
      "</button></div>",
  );
  add(
    "expense.icons",
    "Значок категории",
    (glyphs = ["Cart", "Coffee", "Fuel", "House"], on = 0) =>
      '<div class="ex-icons expenses">' +
      glyphs
        .map((glyph, i) => '<button aria-pressed="' + (i === on) + '">' + art[glyph] + "</button>")
        .join("") +
      "</div>",
    2,
  );
  add(
    "expense.title",
    "Заголовок выбора",
    (name = "Выберите банк") => '<h2 class="ex-title">' + name + "</h2>",
    0,
  );
  add(
    "expense.file",
    "Выбранный файл",
    (name = "statement.pdf", detail = "2 страницы") =>
      '<div class="ex-file">' +
      art.FileCheck +
      "<span>" +
      name +
      (detail ? "<small>" + detail + "</small>" : "") +
      "</span></div>",
    2,
  );
  add(
    "expense.line",
    "Строка выписки, которая не прочиталась",
    (text = "18.05.2027 Покупка SEVER-7 —", detail = "Нет суммы") =>
      '<div class="ex-line">' + text + "<small>" + detail + "</small></div>",
  );
  add(
    "expense.remember",
    "Запомнить ответ",
    (
      title = "Запомнить ответ",
      detail = "Об этом магазине я больше не спрошу.",
      on = true,
      tone = "expenses",
      disabled = false,
    ) =>
      '<div class="ex-remember ' +
      tone +
      '"><span>' +
      title +
      "<small>" +
      detail +
      "</small></span>" +
      h("switch." + (on ? "on" : "off"), title, disabled) +
      "</div>",
    2,
  );
})();
