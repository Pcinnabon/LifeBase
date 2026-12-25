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
    Wallet: svg(
      '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-2"/>',
    ),
    Cart: svg(
      '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
    ),
    Coffee: svg(
      '<path d="M10 2v2m4-2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    ),
    Fuel: svg(
      '<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18m10-9h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/>',
    ),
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
      detail = "Ответите один раз, дальше раздел запомнит.",
      action = "Ответить",
      next = "",
    ) =>
      '<section class="ex-ask expenses"><p>' +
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
      detail = "Об этом магазине раздел больше не спросит.",
      on = true,
    ) =>
      '<div class="ex-remember expenses"><span>' +
      title +
      "<small>" +
      detail +
      "</small></span>" +
      h("switch." + (on ? "on" : "off"), title) +
      "</div>",
    2,
  );
})();
