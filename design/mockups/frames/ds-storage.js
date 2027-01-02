// Home and kitchen: food with what is left of it, the shopping list, the scanner and portions.
// Loaded after ds-expenses.js: the search, the camera and the tick are the same ones.
(() => {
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
    Milk: svg(
      '<path d="M8 2h8"/><path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/>',
    ),
    Beef: svg(
      '<path d="M16.4 13.7A6.5 6.5 0 1 0 6.28 6.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3"/><path d="m18.5 6 1.754 3.5a6.48 6.48 0 0 1-1.854 8.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5"/><circle cx="12.5" cy="8.5" r="2.5"/>',
    ),
    Salad: svg(
      '<path d="M19.496 12a2.5 2.5 0 0 0 .399-2.214A2 2 0 0 0 20.32 6.5 2 2 0 0 0 19 3a2 2 0 0 0-1.5.68 2 2 0 0 0-3.287.424 2.5 2.5 0 0 0-3.189 2.06A3 3 0 0 0 12 12l4-4"/><path d="M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z"/><path d="M7 21h10"/><path d="M9.85 6.907A3.5 3.5 0 0 0 5.05 12"/>',
    ),
    Croissant: svg(
      '<path d="M10.2 18H4.774a1.5 1.5 0 0 1-1.352-.97 11 11 0 0 1 .132-6.487"/><path d="M18 10.2V4.774a1.5 1.5 0 0 0-.97-1.352 11 11 0 0 0-6.486.132"/><path d="M18 5a4 3 0 0 1 4 3 2 2 0 0 1-2 2 10 10 0 0 0-5.139 1.42"/><path d="M5 18a3 4 0 0 0 3 4 2 2 0 0 0 2-2 10 10 0 0 1 1.42-5.14"/><path d="M8.709 2.554a10 10 0 0 0-6.155 6.155 1.5 1.5 0 0 0 .676 1.626l9.807 5.42a2 2 0 0 0 2.718-2.718l-5.42-9.807a1.5 1.5 0 0 0-1.626-.676"/>',
    ),
    Wheat: svg(
      '<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4"/><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0"/><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0"/><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0"/>',
    ),
    CupSoda: svg(
      '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>',
    ),
    Snowflake: svg(
      '<path d="m10 20-1.25-2.5L6 18"/><path d="M10 4 8.75 6.5 6 6"/><path d="m14 20 1.25-2.5L18 18"/><path d="m14 4 1.25 2.5L18 6"/><path d="m17 21-3-6h-4"/><path d="m17 3-3 6 1.5 3"/><path d="M2 12h6.5L10 9"/><path d="m20 10-1.5 2 1.5 2"/><path d="M22 12h-6.5L14 15"/><path d="m4 10 1.5 2L4 14"/><path d="m7 21 3-6-1.5-3"/><path d="m7 3 3 6h4"/>',
    ),
    SprayCan: svg(
      '<path d="m12 19 8-3"/><path d="M14 6h-2"/><path d="M18 8.172V5a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3.172"/><path d="m20 11-8 3"/><path d="M20 20a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-9a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3z"/><path d="M4 10h.01"/><path d="M4 2h.01"/><path d="M4 6h.01"/><path d="M8 4h.01"/><path d="M8 8h.01"/>',
    ),
    PackageSearch: svg(
      '<path d="M12 22V12"/><path d="M20.27 18.27 22 20"/><path d="M21 10.498V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l.98-.559"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 8.997 5.148"/><circle cx="18.5" cy="16.5" r="2.5"/>',
    ),
    Bath: svg(
      '<path d="M10 4 8 6"/><path d="M17 19v2"/><path d="M2 12h20"/><path d="M7 19v2"/><path d="M9 5 7.621 3.621A2.121 2.121 0 0 0 4 5v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
    ),
    ChefHat: svg(
      '<path d="M10 11v5"/><path d="M14 11v5"/><path d="M6 12.65c0-.457-.316-.844-.727-1.041A4 4 0 0 1 7.52 4.034a1.53 1.53 0 0 0 1.367-.547 4 4 0 0 1 6.225 0 1.53 1.53 0 0 0 1.367.547 4 4 0 0 1 2.248 7.575c-.411.197-.727.584-.727 1.04V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M6 16h12"/>',
    ),
    Barcode: svg(
      '<path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/>',
    ),
    PackagePlus: svg(
      '<path d="M12 22V12"/><path d="M16 17h6"/><path d="M19 14v6"/><path d="M21 10.535V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.675-.955"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 8.997 5.148"/>',
    ),
    CircleSlash: svg(
      '<circle cx="12" cy="12" r="10"/><line x1="9" x2="15" y1="15" y2="9"/>',
    ),
    Minus: svg(
      '<path d="M5 12h14"/>',
    ),
    BookCheck: svg(
      '<path d="M12 5v16"/><path d="m16 12 2 2 4-4"/><path d="M22 6V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2h4.001A2 2 0 0 0 22 17v-1.344"/>',
    ),
    ReceiptText: svg(
      '<path d="M13 16H8"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"/>',
    ),
    UserPlus: svg(
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
    ),
    PencilLine: svg(
      '<path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
    ),
  });
  const to = (id) => (id ? ' data-jump="' + id + '"' : "");
  const small = (detail, wrong = false) =>
    detail ? "<small" + (wrong ? ' class="wrong"' : "") + ">" + detail + "</small>" : "";
  const sign = (glyph, label, next = "", off = false) =>
    DS.button("sign", art[glyph], "icon", label)
      .replace(' id="sign"', "")
      .replace("<button", "<button" + to(next) + (off ? " disabled" : ""));

  // No icon: under the name of the category it would repeat in every row.
  add(
    "storage.item",
    "Товар и сколько его осталось",
    (
      name = "Молоко",
      detail = "До 18 июня",
      value = "1,2 л",
      { low = false, past = false, next = "" } = {},
    ) =>
      '<button class="hm-item jr-line ex-row st-item"' +
      to(next) +
      "><span>" +
      name +
      small(detail, past) +
      '</span><b class="ex-sum' +
      (low ? " low" : "") +
      '">' +
      value +
      "</b></button>",
  );
  add(
    "storage.row",
    "Строка со значком и числом",
    (glyph = "ChefHat", name = "Гречка с курицей", detail = "Всё есть дома", value = "2 порции", next = "") =>
      '<button class="hm-item st-row storage"' +
      to(next) +
      "><i>" +
      art[glyph] +
      "</i><span>" +
      name +
      small(detail) +
      "</span>" +
      (value ? "<em>" + value + "</em>" : "") +
      art.ChevronRight +
      "</button>",
  );
  // Not bought for longer than usual. In the card of the thing its name stands above already.
  add(
    "storage.question",
    "Вопрос, осталось ли, с тремя ответами",
    (
      name = "Овсяные хлопья",
      detail = "Обычно 800 г раз в месяц, последний раз 40 дней назад. Ещё есть?",
      answers = [["Есть"], ["Закончилось"], ["Больше не нужно"]],
    ) =>
      '<div class="st-question storage"><p>' +
      (name ? "<b>" + name + "</b>" : "") +
      small(detail) +
      "</p><div>" +
      answers
        .map(([label, next = ""], i) =>
          DS.button("answer" + i, label, i < 2 ? "soft" : "ghost").replace("<button", "<button" + to(next)),
        )
        .join("") +
      "</div></div>",
  );
  // A photo a member has taken; the board draws a stand-in.
  const photo = (glyph, next = "", label = "") =>
    glyph
      ? next
        ? '<button class="st-photo" aria-label="' + label + '"' + to(next) + ">" + art[glyph] + "</button>"
        : '<span class="st-photo">' + art[glyph] + "</span>"
      : "";
  // The row opens the order; the button names the next stage and asks before it moves.
  add(
    "storage.order",
    "Строка заказа со следующим этапом",
    (
      name = "Коврик в ванную",
      detail = "50 на 80, серый",
      button = DS.button("stage", "В пути", "soft"),
      { open = "", glyph = "" } = {},
    ) =>
      '<div class="ex-read st-buy st-order storage"><button class="ex-open"' +
      to(open) +
      ">" +
      photo(glyph) +
      "<span><u>" +
      name +
      "</u>" +
      small(detail) +
      "</span></button>" +
      button +
      "</div>",
  );
  // Only the box ticks a row off. The row opens the item, the cross asks first.
  add(
    "storage.buy",
    "Строка списка покупок",
    (
      name = "Яйца",
      detail = "Омлет с сыром, 15 июня",
      value = "10 шт",
      done = false,
      next = "",
      remove = "Убрать из списка",
      { open = "", ask = "", glyph = "" } = {},
    ) =>
      '<div class="ex-read st-buy storage' +
      (done ? " done" : "") +
      '"><button class="ex-tick" role="checkbox" aria-checked="' +
      done +
      '" aria-label="' +
      name +
      '"' +
      to(next) +
      "><i>" +
      (done ? art.Check : "") +
      '</i></button><button class="ex-open"' +
      to(open) +
      ">" +
      photo(glyph) +
      "<span><u>" +
      name +
      "</u>" +
      small(detail) +
      "</span>" +
      (value ? '<b class="ex-sum">' + value + "</b>" : "") +
      "</button>" +
      sign("X", remove + ": " + name, ask) +
      "</div>",
  );
  // In the shop: a large box, a large name, how much, and the photo at the other edge.
  add(
    "storage.shop",
    "Строка режима покупки",
    (name = "Молоко", value = "8 шт по 500 мл", done = false, next = "", glyph = "", look = "", label = "Показать фото") =>
      '<div class="ex-read st-shop storage' +
      (done ? " done" : "") +
      '"><button class="ex-tick" role="checkbox" aria-checked="' +
      done +
      '" aria-label="' +
      name +
      '"' +
      to(next) +
      "><i>" +
      (done ? art.Check : "") +
      "</i></button><span><u>" +
      name +
      "</u>" +
      small(value) +
      "</span>" +
      photo(glyph, look, label + ": " + name) +
      "</div>",
  );
  add(
    "storage.left_to_buy",
    "Сколько осталось и вход в режим покупки",
    (text = "Осталось купить 6 товаров", button = DS.button("shop", "Режим покупки", "soft")) =>
      '<div class="st-line st-go storage"><span>' + text + "</span>" + button + "</div>",
  );
  add(
    "storage.taken",
    "Сколько взято из списка",
    (count = 2, total = 7) =>
      '<div class="jr-progress st-taken"><b>' +
      count +
      " / " +
      total +
      '</b><div><i style="width:' +
      (count / total) * 100 +
      '%"></i></div></div>',
  );
  add(
    "storage.photo",
    "Фото товара",
    (glyph = "Milk", remove = "Убрать фото", next = "") =>
      '<div class="st-picture storage">' + art[glyph] + (next ? sign("X", remove, next) : "") + "</div>",
  );
  add(
    "storage.quick",
    "Поле и кнопка в одной строке",
    (
      field = DS.field("quick", "Продукт или товар", 100),
      button = DS.button("quickAdd", "Добавить", "primary"),
    ) => '<div class="st-quick"><div>' + field + "</div>" + button + "</div>",
    2,
  );
  add(
    "storage.pair",
    "Два поля или две кнопки рядом",
    (first = DS.field("count", "Сколько штук", 6), second = DS.field("size", "Объём одной, мл", 6)) =>
      '<div class="st-pair">' + first + second + "</div>",
    2,
  );
  add(
    "storage.range",
    "От минимума до максимума",
    (least = DS.field("least", "Минимум, шт", 6), most = DS.field("most", "Максимум, шт", 6)) =>
      '<div class="st-range">' + least + art.ArrowRight + most + "</div>",
    2,
  );
  add(
    "storage.portions",
    "Сколько порций",
    (label = "Порций", value = 2, words = ["Меньше порций", "Больше порций"]) =>
      '<div class="st-portions storage" role="group" aria-label="' +
      label +
      '"><span>' +
      label +
      "</span>" +
      sign("Minus", words[0], "", value < 2) +
      "<b>" +
      value +
      "</b>" +
      sign("Plus", words[1]) +
      "</div>",
    2,
  );
  add(
    "storage.select",
    "Выбор из списка",
    (label = "День", value = "Сегодня") =>
      '<button class="st-select" aria-haspopup="listbox"><span><small>' +
      label +
      "</small>" +
      value +
      "</span>" +
      art.ChevronDown +
      "</button>",
    2,
  );
  // A known package is counted, an unknown one waits for its name.
  add(
    "storage.scanned",
    "Отсканированный товар",
    (
      name = "Кефир",
      detail = "Годен до 24 июня",
      value = "900 мл",
      { fill = "", wrong = false, one = false, next = "", words = ["Меньше", "Больше", "Убрать"] } = {},
    ) =>
      '<div class="st-line st-scanned storage"><button class="ex-open"' +
      to(next) +
      "><span>" +
      name +
      small(detail, wrong) +
      "</span>" +
      (fill ? "<em>" + fill + "</em>" : '<b class="ex-sum">' + value + "</b>") +
      "</button>" +
      (fill
        ? sign("Trash", words[2] + ": " + name)
        : sign(one ? "Trash" : "Minus", words[one ? 2 : 0] + ": " + name) +
          sign("Plus", words[1] + ": " + name)) +
      "</div>",
  );
  add(
    "storage.left",
    "Сколько осталось",
    (value = "1,2 л", facts = ["Хватит примерно на 2 дня", "До 18 июня"]) =>
      '<div class="st-left"><b>' +
      value +
      "</b>" +
      facts.map((fact) => "<p>" + fact + "</p>").join("") +
      "</div>",
    4,
  );
  add(
    "storage.entry",
    "Запись истории",
    (value = "+900 мл", detail = "По чеку · 13 июня · Лена", undo = "Отменить запись", next = "") =>
      '<div class="st-line st-entry"><span>' +
      value +
      small(detail) +
      "</span>" +
      sign("Undo", undo, next) +
      "</div>",
  );
  add(
    "storage.code",
    "Штрихкод товара",
    (value = "4870000000012", detail = "В упаковке 900 мл", remove = "Убрать штрихкод") =>
      '<div class="st-line st-code"><span>' +
      value +
      small(detail) +
      "</span>" +
      sign("Trash", remove) +
      "</div>",
  );
  add(
    "storage.fact",
    "Продукт рецепта",
    (name = "Яйца", detail = "", value = "5 шт", missing = false) =>
      '<div class="st-line st-fact"><span>' +
      name +
      small(detail, missing) +
      "</span>" +
      (value ? "<em>" + value + "</em>" : "") +
      "</div>",
  );
  add(
    "storage.categories",
    "Категории со значками",
    (
      items = [
        ["Milk", "Молочное и яйца"],
        ["Beef", "Мясо и рыба"],
        ["Salad", "Овощи и фрукты"],
      ],
      on = 0,
    ) =>
      '<div class="jr-choices st-categories storage">' +
      items.map(([glyph, name], i) => DS.chip(art[glyph] + name, i === on)).join("") +
      "</div>",
    3,
  );
  add(
    "storage.add",
    "Добавить в день",
    (label = "Добавить блюдо", next = "") =>
      '<button class="st-add"' + to(next) + ">" + art.Plus + label + "</button>",
    2,
  );
  add(
    "storage.steps",
    "Как готовить",
    (lines = ["Взбить яйца с молоком.", "Вылить на горячую сковороду."]) =>
      '<ol class="st-steps">' + lines.map((line) => "<li>" + line + "</li>").join("") + "</ol>",
    0,
  );
})();
