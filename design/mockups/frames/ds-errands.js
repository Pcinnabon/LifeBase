// Errands: a row to tick, the first page that only leads on, labels, the checklist and
// what a friend asks for. Loaded after ds-storage.js: the select and the tick are the same ones.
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
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths +
    "</svg>";
  // A name of its own: some of these are drawn elsewhere in another size.
  Object.assign(art, {
    Flag: svg(
      '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
    ),
    LayoutTemplate: svg(
      '<rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/>',
    ),
    Bot: svg(
      '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
    ),
    ErTag: svg(
      '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    ),
    ErHome: svg(
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    ),
    ErHeart: svg(
      '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
    ),
    ErCar: svg(
      '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    ),
    ErPaper: svg(
      '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    ),
    ErHealth: svg(
      '<path d="M11 2v2"/><path d="M5 2v2"/><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"/><path d="M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
    ),
    ErWork: svg(
      '<path d="M12 12h.01"/><path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M22 13a18.15 18.15 0 0 1-20 0"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    ),
    ErMoney: svg(
      '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    ),
    ErBag: svg(
      '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>',
    ),
    ErPlane: svg(
      '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    ),
    ErSprout: svg(
      '<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>',
    ),
    ErBaby: svg(
      '<path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M15 12h.01"/><path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/><path d="M9 12h.01"/>',
    ),
    ErHammer: svg(
      '<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
    ),
    ErLaptop: svg(
      '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/>',
    ),
    ErShirt: svg(
      '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>',
    ),
    ErGift: svg(
      '<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/>',
    ),
    ErStudy: svg(
      '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    ),
    ErOffices: svg(
      '<path d="M10 18v-7"/><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>',
    ),
    ErPhone: svg(
      '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
    ),
    ErSport: svg(
      '<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>',
    ),
    ErScissors: svg(
      '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
    ),
    ErTicket: svg(
      '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
    ),
    ErPalette: svg(
      '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
    ),
    ErPaw: svg(
      '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
    ),
  });
  const to = (id) => (id ? ' data-jump="' + id + '"' : "");
  const small = (detail, wrong = false) =>
    detail ? "<small" + (wrong ? ' class="wrong"' : "") + ">" + detail + "</small>" : "";
  const box = (done, large = "") =>
    '<i class="er-box' + large + (done ? " on" : "") + '">' + (done ? art.Check : "") + "</i>";
  const tick = (name, done, next, large = "") =>
    '<button class="er-tick" role="checkbox" aria-checked="' +
    done +
    '" aria-label="' +
    name +
    '"' +
    to(next) +
    ">" +
    box(done, large) +
    "</button>";
  const flag = (label) =>
    label ? '<em class="er-flag" role="img" aria-label="' + label + '">' + art.Flag + "</em>" : "";

  // It leads on. Icons only where every row has its own; inside an errand rows have none.
  add(
    "errands.row",
    "Строка, которая ведёт дальше",
    (glyph = "ErHome", name = "Дом", detail = "", value = "6", next = "", current = false) =>
      '<button class="er-row personal' +
      (current ? " now" : "") +
      '"' +
      to(next) +
      ">" +
      (glyph ? art[glyph] : "") +
      "<span>" +
      name +
      small(detail) +
      "</span>" +
      (value ? "<em>" + value + "</em>" : "") +
      art.ChevronRight +
      "</button>",
  );
  add(
    "errands.add",
    "Строка, которая добавляет",
    (glyph = "Plus", name = "Новая метка", next = "") =>
      '<button class="er-row er-add personal"' + to(next) + ">" + art[glyph] + "<span>" + name + "</span></button>",
    2,
  );
  // The box finishes, the row opens. A label or a day the page is about is not repeated.
  add(
    "errands.item",
    "Дело с отметкой",
    (
      name = "Передать показания счётчиков",
      detail = "Дом · срок был вчера",
      value = "",
      { late = false, done = false, taken = done, important = "", tap = "", open = "" } = {},
    ) =>
      '<div class="er-item personal' +
      (late ? " late" : "") +
      (done ? " done" : "") +
      '">' +
      tick(name, taken, tap) +
      '<button class="er-open"' +
      to(open) +
      "><span><u>" +
      name +
      "</u>" +
      flag(important) +
      small(detail) +
      "</span>" +
      (value ? "<em>" + value + "</em>" : "") +
      "</button></div>",
  );
  add(
    "errands.heading",
    "День над делами",
    (name = "Среда", note = "16 июня", late = false) =>
      '<header class="er-heading' +
      (late ? " late" : "") +
      '"><h2>' +
      name +
      "</h2>" +
      (note ? "<span>" + note + "</span>" : "") +
      "</header>",
    0,
  );
  add(
    "errands.title",
    "Название дела и большая отметка",
    (name = "Уборка квартиры", lines = ["Воскресенье, 20 июня"], { done = false, late = false, tap = "", box = true } = {}) =>
      '<div class="er-title personal' +
      (late ? " late" : "") +
      '">' +
      (box ? tick(name, done, tap, " large") : "") +
      "<div><h2>" +
      name +
      "</h2>" +
      lines.map((line) => "<p>" + line + "</p>").join("") +
      "</div></div>",
    0,
  );
  add(
    "errands.step",
    "Пункт чек-листа",
    (name = "Пропылесосить", done = false, next = "") =>
      '<button class="er-row er-step personal' +
      (done ? " done" : "") +
      '" role="checkbox" aria-checked="' +
      done +
      '"' +
      to(next) +
      ">" +
      box(done) +
      "<span>" +
      name +
      "</span></button>",
  );
  add(
    "errands.stepEdit",
    "Пункт чек-листа в новом деле",
    (name = "Взять документы", remove = "Удалить пункт 1", label = "Пункт 1") =>
      '<div class="er-stepedit"><input readonly aria-label="' +
      label +
      '" value="' +
      name +
      '">' +
      DS.button("drop", art.X, "icon", remove).replace(' id="drop"', "") +
      "</div>",
    2,
  );
  add(
    "errands.pick",
    "Метка в окне выбора",
    (glyph = "ErCar", name = "Машина", on = true) =>
      '<button class="er-row personal" role="checkbox" aria-checked="' +
      on +
      '">' +
      art[glyph] +
      "<span>" +
      name +
      "</span>" +
      box(on) +
      "</button>",
    2,
  );
  // One of a few: who does it, how important it is.
  add(
    "errands.choice",
    "Один ответ из нескольких",
    (name = "Обычная", detail = "Напомним раз в три дня.", on = true, next = "") =>
      '<button class="er-choice personal" role="radio" aria-checked="' +
      on +
      '"' +
      to(next) +
      "><span>" +
      name +
      small(detail) +
      "</span>" +
      (on ? art.Check : "") +
      "</button>",
    2,
  );
  add(
    "errands.signs",
    "Значок метки",
    (
      label = "Значок",
      on = 0,
      signs = ["ErTag", "ErHome", "ErHeart", "ErBaby", "ErPaw", "ErSprout", "ErCar", "ErHammer", "ErLaptop", "ErShirt", "ErBag", "ErGift", "ErWork", "ErStudy", "ErPaper", "ErOffices", "ErMoney", "ErPhone", "ErHealth", "ErSport", "ErScissors", "ErTicket", "ErPalette", "ErPlane"],
    ) =>
      '<div class="er-signs personal"><p>' +
      label +
      '</p><div role="radiogroup" aria-label="' +
      label +
      '">' +
      signs
        .map((glyph, i) => '<button role="radio" aria-checked="' + (i === on) + '" aria-label="' + label + " " + (i + 1) + '">' + art[glyph] + "</button>")
        .join("") +
      "</div></div>",
    2,
  );
  add(
    "errands.switch",
    "Ответ «да» или «нет»",
    (name = "Считать от выполнения", detail = "Если сделать позже, следующее тоже сдвинется", on = false) =>
      '<div class="er-row er-switch personal"><span>' +
      name +
      small(detail) +
      "</span>" +
      h("switch." + (on ? "on" : "off"), name) +
      "</div>",
    2,
  );
  // A friend asks: two answers of one size.
  add(
    "errands.asked",
    "Просьба друга",
    (name = "Починить кран", detail = "от: Артём, срок: пятница", first = DS.button("take", "Беру", "primary"), second = DS.button("refuse", "Не могу", "soft"), next = "") =>
      '<div class="er-asked personal"><button class="er-open"' +
      to(next) +
      "><span><b>" +
      name +
      "</b>" +
      small(detail) +
      "</span></button><div>" +
      first +
      second +
      "</div></div>",
  );
  // On a computer the first page keeps the list on the left and what it leads to on the right.
  add(
    "errands.columns",
    "Метки слева, дела справа",
    (list = "", side = "") => '<div class="jr-split er-columns"><div>' + list + "</div><div>" + side + "</div></div>",
  );
})();
