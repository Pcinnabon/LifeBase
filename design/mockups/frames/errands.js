// Errands: what has to be done, by day and by label, alone and with friends. Every name is
// made up. Today is Monday, June 14, 2027.
const perTitle = "Личные дела|Errands";
const perWide = () => matchMedia("(min-width: 960px)").matches;
const perTools = () =>
  jump(DS.barIcon("search", "Search", t("Найти дело|Find an errand")), "PER.search") +
  jump(DS.barIcon("settings", "Settings", t("Настройки дел|Errand settings")), "PER.settings");
const perDots = (to, label = "Что сделать с делом|What to do with the errand") => () =>
  jump(DS.barIcon("more", "Dots", t(label)), to);
const important = () => t("Высокая важность|High importance");
const block = (...rows) => '<div class="jr-panel er-block">' + rows.join("") + "</div>";
const quiet = (text) => '<p class="er-quiet">' + t(text) + "</p>";
const dayHead = (name, note = "", late = false) => h("errands.heading", t(name), t(note), late);
const leads = (glyph, name, detail, value, to, now = false) =>
  h("errands.row", glyph, t(name), t(detail), t(String(value)), to, now);
const plus = (name, to, glyph = "Plus") => h("errands.add", glyph, t(name), to);
const undone = (text, to) => DS.toast(t(text), { tone, action: t("Вернуть|Undo"), to });

// The same errands everywhere: a name, whether it is important, its labels, how it repeats.
const ERRANDS = {
  meters: ["Передать показания счётчиков|Send the meter readings", true, "Дом|Home", "каждый месяц|every month"],
  doctor: ["Отвезти маму к врачу|Take mum to the doctor", true, "Семья, Здоровье|Family, Health"],
  gift: ["Купить подарок Артёму|Buy a present for Artem"],
  bins: ["Вынести мусор|Take the bins out", false, "Дом|Home", "через день|every other day"],
  insurance: ["Продлить страховку|Renew the insurance", true, "Машина, Документы|Car, Papers", "последний день|the last day"],
  suit: ["Забрать костюм из химчистки|Fetch the suit from the cleaner’s", false, "", "делает Катя|Katya does it"],
  internet: ["Оплатить интернет|Pay for the internet", false, "Дом|Home", "каждый месяц|every month"],
  flowers: ["Полить цветы|Water the flowers", false, "Дом|Home", "через 5 дней после выполнения|5 days after it is done"],
  cleaning: ["Уборка квартиры|Clean the flat", false, "Дом|Home", "каждую неделю|every week"],
  cake: ["Заказать торт|Order the cake", false, "Семья|Family"],
  shelf: ["Повесить полку в коридоре|Put up the shelf in the hall", false, "Дом|Home"],
};
// `own` is a page of one label: it does not say the label again, but says the day.
const errand = (key, { own = false, day = "", late = false, done = false, extra = "", tap = "", open } = {}) => {
  const [name, isImportant = false, labels = "", more = ""] = ERRANDS[key];
  const detail = [own ? "" : labels, more, extra]
    .filter(Boolean)
    .map((part) => t(part))
    .join(" · ");
  return h("errands.item", t(name), detail, t(day), {
    late,
    done,
    important: isImportant ? important() : "",
    tap,
    open: open ?? (key === "suit" ? "PER.errand.given" : "PER.errand"),
  });
};

const LABELS = [
  ["ErHome", "Дом|Home", 6],
  ["ErHeart", "Семья|Family", 3],
  ["ErCar", "Машина|Car", 1],
  ["ErPaper", "Документы|Papers", 2],
  ["ErHealth", "Здоровье|Health", 2],
];
// The first page only leads on: no errand stands on it.
const perMenu = (now = "") =>
  block(
    leads("Sun", "Сегодня|Today", "1 не сделано вчера|1 not done yesterday", 4, "PER.today", now === "today"),
    leads("CalendarDays", "Планы|Plans", "ближайшее завтра|next tomorrow", 6, "PER.plans", now === "plans"),
    leads("UsersRound", "Поручения|With friends", "Артём ждёт ответа|Artem waits for an answer", 2, "PER.given", now === "given"),
  ) +
  block(
    dayHead("Метки|Labels"),
    ...LABELS.map(([glyph, name, count], i) => leads(glyph, name, "", count, "PER.label", now === "label" && i === 0)),
    leads("Inbox", "Без метки|No label", "", 2, "PER.unlabelled", now === "unlabelled"),
    plus("Новая метка|New label", "PER.labelNew"),
  );
const addErrand = (label) => {
  // On a phone the button floats, on a computer it ends the column.
  after += h("fab", t("Дело|Errand"), "PER.new");
  return '<div class="er-go">' + go(label, "PER.new") + "</div>";
};
const columns = (menu, side, inner) =>
  h("errands.columns", menu, side).replace("er-columns", "er-columns" + (inner ? " inner" : ""));
// A list is a page of its own on a phone and the right column on a computer, where the bar
// keeps the name of the section.
const listPage = (p, suffix, title, place, content, { add = "", tools, wide = perTools } = {}) => {
  const state = {};
  p(
    suffix,
    title,
    () => {
      if (perWide()) Object.assign(state.page, { title: perTitle, previous: "", tools: wide });
      return columns(
        perMenu(place),
        '<div class="er-side"><h2>' + t(title) + "</h2>" + (tools ? tools() : "") + "</div>" + content() + (add ? addErrand(add) : ""),
        true,
      );
    },
    "PER.home",
    { tools },
  );
  state.page = journeys.at(-1);
};
const loadingAndError = (p, title, id, options = {}) => {
  p("loading", title, () => j("loading"), "PER.home", options);
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", id), "PER.home", options);
};
// In plans and labels a tick asks first, and the errand stays in its place until the page is left.
const askDone = (parent, left = "") =>
  ask(
    parent,
    "Отметить дело сделанным?|Mark the errand as done?",
    "«Полить цветы»" + left + "|“Water the flowers”" + left,
    go("Сделано|Done", parent + ".done"),
    ghost("Отмена|Cancel", parent),
  );

const TODAY = "Понедельник, 14 июня|Monday, June 14";
const yesterday = (tap = "PER.today.done") =>
  block(
    dayHead("Не сделано вчера|Not done yesterday", "", true),
    errand("meters", { late: true, extra: "срок был вчера|was due yesterday", tap }),
  );
const perToday = {
  "": () =>
    yesterday() +
    block(
      dayHead(TODAY, "3"),
      errand("doctor", { day: "15:00", tap: "PER.today.steps" }),
      errand("gift", { tap: "PER.today.done" }),
      errand("bins", { tap: "PER.today.done" }),
    ),
  done: () =>
    undone("Сделано. Следующее: 16 июня|Done. Next: June 16", "PER.today") +
    yesterday() +
    block(dayHead(TODAY, "2"), errand("doctor", { day: "15:00" }), errand("gift")) +
    block(dayHead("Сделано|Done", "1"), errand("bins", { done: true, tap: "PER.today" })),
};

groupOf(29, "PER.home", "", (p) => {
  const page = (menu, side = "") => {
    after += h("fab", t("Дело|Errand"), "PER.new");
    return side ? columns(menu, side) : menu;
  };
  p("", perTitle, () => page(perMenu(perWide() ? "today" : ""), '<div class="er-side"><h2>' + t("Сегодня|Today") + "</h2></div>" + perToday[""]() + '<div class="er-go">' + go("Дело на сегодня|Errand for today", "PER.new") + "</div>"), "", { tools: perTools });
  p(
    "empty",
    perTitle,
    () =>
      summary(
        "Здесь будут ваши дела|Your errands will be here",
        "",
        "Записаться к врачу, оплатить интернет, поменять фильтр раз в полгода. Важное не потеряется, повторы появятся сами.|Book the dentist, pay for the internet, change the filter twice a year. What matters is not lost, what repeats comes back by itself.",
        "Tasks",
      ) +
      actions(
        go("Добавить дело|Add an errand", "PER.new"),
        ghost("Перенести список через ИИ|Bring a list in with AI", "PER.ai"),
      ),
    "",
    { tools: () => jump(DS.barIcon("settings", "Settings", t("Настройки дел|Errand settings")), "PER.settings") },
  );
  p("loading", perTitle, () => j("loading"), "", { tools: perTools });
  p("error", perTitle, () => retry("Проверьте подключение.|Check your connection.", "PER.home"), "", { tools: perTools });
  p(
    "offline",
    perTitle,
    () =>
      offline("Дела видны, а менять их можно будет, когда связь вернётся.|You can read your errands and change them once the connection is back.") +
      perMenu(),
    "",
    { tools: perTools },
  );
});

groupOf(29, "PER.today", "PER.home", (p) => {
  const title = "Сегодня|Today";
  const add = "Дело на сегодня|Errand for today";
  listPage(p, "", title, "today", perToday[""], { add });
  listPage(p, "done", title, "today", perToday.done, { add });
  p("steps", title, () =>
    ask(
      "PER.today",
      "Отметить дело сделанным?|Mark the errand as done?",
      "В чек-листе осталось 2 пункта.|2 steps of the checklist are left.",
      go("Всё равно сделано|Done anyway", "PER.today.done"),
      ghost("Отмена|Cancel", "PER.today"),
    ),
  );
  listPage(
    p,
    "allDone",
    title,
    "today",
    () =>
      panel(note("На сегодня всё сделано.|Everything for today is done.")) +
      block(dayHead("Сделано|Done", "2"), errand("doctor", { done: true, day: "15:00" }), errand("bins", { done: true })),
    { add },
  );
  listPage(p, "none", title, "today", () => panel(note("На сегодня дел нет.|Nothing for today.")), { add });
  loadingAndError(p, title, "PER.today");
});

groupOf(29, "PER.plans", "PER.home", (p) => {
  const title = "Планы|Plans";
  const add = "Дело на завтра|Errand for tomorrow";
  const days = (done = false) =>
    block(dayHead("Завтра|Tomorrow", "вт, 15 июня|Tue, June 15"), errand("insurance", { tap: "PER.plans.ask" }), errand("suit")) +
    block(dayHead("Среда|Wednesday", "16 июня|June 16"), errand("internet", { tap: "PER.plans.ask" })) +
    block(dayHead("Суббота|Saturday", "19 июня|June 19"), errand("flowers", { done, tap: done ? "PER.plans" : "PER.plans.ask" })) +
    block(dayHead("Воскресенье|Sunday", "20 июня|June 20"), errand("cleaning", { tap: "PER.plans.ask" })) +
    block(dayHead("Среда|Wednesday", "23 июня|June 23"), errand("cake", { tap: "PER.plans.ask" }));
  listPage(p, "", title, "plans", () => days(), { add });
  p("ask", title, () => askDone("PER.plans"));
  listPage(p, "done", title, "plans", () => undone("Сделано. Следующее: 19 июня|Done. Next: June 19", "PER.plans") + days(true), { add });
  listPage(p, "none", title, "plans", () => panel(note("Дел на следующие дни пока нет.|Nothing for the days to come yet.")), { add });
  loadingAndError(p, title, "PER.plans");
});

const labelRows = (done = false, id = "PER.label") =>
  block(
    errand("meters", { own: true, day: "вчера|yesterday", late: true, tap: id + ".ask" }),
    errand("bins", { own: true, day: "сегодня|today", tap: id + ".ask" }),
    errand("internet", { own: true, day: "ср|Wed", tap: id + ".ask" }),
    errand("flowers", { own: true, day: "сб|Sat", done, tap: done ? id : id + ".ask" }),
    errand("cleaning", { own: true, day: "вс|Sun", extra: "5 пунктов|5 steps", tap: id + ".ask" }),
    errand("shelf", { own: true, tap: id + ".ask" }),
  );
const doneRow = (count) => block(leads("", "Сделанные|Done", "", count, "PER.done"));
groupOf(29, "PER.label", "PER.home", (p) => {
  const title = "Дом|Home";
  const options = {
    add: "Дело с меткой «Дом»|Errand labelled “Home”",
    tools: perDots("PER.label.menu", "Что сделать с меткой|What to do with the label"),
  };
  listPage(p, "", title, "label", () => labelRows() + doneRow(8), options);
  p("ask", title, () => askDone("PER.label"));
  listPage(p, "done", title, "label", () => undone("Сделано. Следующее: 19 июня|Done. Next: June 19", "PER.label") + labelRows(true) + doneRow(9), options);
  p("menu", title, () =>
    sheet(
      "PER.label",
      title,
      block(
        plus("Изменить метку|Edit label", "PER.labelEdit", "Pencil"),
        plus("Удалить|Delete", "PER.label.delete", "Trash"),
      ),
      ghost("Закрыть|Close", "PER.label"),
    ),
  );
  p("delete", title, () =>
    confirmAction(
      "Удалить метку?|Delete the label?",
      "Если удалить метку, дела останутся и попадут в «Без метки».|If you delete a label, its errands stay and go to “No label”.",
      "Удалить|Delete",
      "PER.home",
      "PER.label",
    ),
  );
  listPage(p, "none", title, "label", () => panel(note("Открытых дел нет.|No open errands.")), options);
  loadingAndError(p, title, "PER.label");
});

groupOf(29, "PER.unlabelled", "PER.home", (p) =>
  listPage(
    p,
    "",
    "Без метки|No label",
    "unlabelled",
    () =>
      block(
        errand("gift", { own: true, day: "сегодня|today", tap: "PER.label.ask" }),
        errand("suit", { own: true, day: "завтра|tomorrow" }),
      ) + doneRow(3),
    { add: "Новое дело|New errand" },
  ),
);

groupOf(29, "PER.search", "PER.home", (p) => {
  const title = "Поиск|Search";
  // The search is the page: it stands in the bar.
  const search = (text = "", to = "") => () =>
    h("bar.search", t("Найти дело|Find an errand"), t(text), to).replace('class="app-search"', 'class="app-search page"');
  const page = (suffix, find, content) => p(suffix, title, content, "PER.home", { tools: find });
  page("", search("", "PER.search.found"), () =>
    block(
      leads("Flag", "Важные|Important", "", 3, "PER.important"),
      leads("Repeat", "Повторяются|Repeating", "", 5, "PER.repeating"),
      leads("Check", "Сделанные|Done", "", 12, "PER.done"),
    ),
  );
  page("found", search("цвет|water", "PER.search.none"), () =>
    block(errand("flowers", { day: "сб|Sat", tap: "PER.label.ask" })),
  );
  page("none", search("лыжи|skis"), () => panel(note("Таких дел нет.|No such errands.")));
});

groupOf(29, "PER.important", "PER.search", (p) =>
  p("", "Важные|Important", () =>
    block(
      errand("meters", { day: "вчера|yesterday", late: true, tap: "PER.label.ask" }),
      errand("doctor", { day: "сегодня|today", tap: "PER.label.ask" }),
      errand("insurance", { day: "завтра|tomorrow", tap: "PER.label.ask" }),
    ),
  ),
);
groupOf(29, "PER.repeating", "PER.search", (p) =>
  p("", "Повторяются|Repeating", () =>
    block(
      errand("meters", { day: "вчера|yesterday", late: true, tap: "PER.label.ask" }),
      errand("bins", { day: "сегодня|today", tap: "PER.label.ask" }),
      errand("internet", { day: "ср|Wed", tap: "PER.label.ask" }),
      errand("flowers", { day: "сб|Sat", tap: "PER.label.ask" }),
      errand("cleaning", { day: "вс|Sun", tap: "PER.label.ask" }),
    ),
  ),
);
// History: nothing to tick. A tap opens the errand, where it can be brought back.
groupOf(29, "PER.done", "PER.search", (p) => {
  const title = "Сделанные|Done";
  const was = (name, detail, day) => leads("", name, detail, day, "PER.errand.done").replace(art.ChevronRight, "");
  p("", title, () =>
    block(
      was("Повесить полку в коридоре|Put up the shelf in the hall", "Дом|Home", "вчера|yesterday"),
      was("Вынести мусор|Take the bins out", "Дом · Катя|Home · Katya", "вчера|yesterday"),
      was("Полить цветы|Water the flowers", "Дом · пропущено|Home · skipped", "11 июня|June 11"),
      was("Позвонить бабушке|Call grandma", "Семья|Family", "10 июня|June 10"),
    ),
  );
  p("empty", title, () => panel(note("Здесь появятся сделанные и пропущенные дела.|What is done and skipped will be here.")));
});

const blank = (name, example) =>
  field(name).replace('value=""', 'value="" placeholder="' + t(example) + '"');
// The start and the end side by side: an errand may last.
const hoursPair = (start, end, to = "") =>
  '<div class="pl-pair">' +
  [["Время|Time", start], ["До|Until", end]]
    .map(([name, value]) => "<div>" + (value ? field(name, value) : blank(name, "--:--")).replace("<input", to ? '<input data-jump="' + to + '"' : "<input") + "</div>")
    .join("") +
  "</div>";
const rows = ({ labels = "нет|none", when = "без даты|no date", repeat = "нет|no", who = "я|me", importance = "обычная|normal", busy = "" } = {}, base = "PER.new", more = "") =>
  block(
    leads("", "Метки|Labels", "", labels, base + ".labels"),
    leads("", "Когда|When", "", when, base + ".when"),
    leads("", "Повтор|Repeat", "", repeat, "PER.repeat"),
    // Only with a day and both hours: there is something to take up.
    busy ? h("errands.switch", t("Просто занимает время|Only takes up time"), t("Отмечать не нужно, план обходит эти часы|Nothing to mark, the plan goes around these hours"), busy === "on") : "",
    leads("", "Кто делает|Who does it", "", who, base + ".who"),
    leads("", "Важность|Importance", "", importance, base + ".importance"),
    more,
  );
groupOf(29, "PER.new", "PER.home", (p) => {
  const title = "Новое дело|New errand";
  const NAME = "Записать машину на сервис|Book the car in for a service";
  const CHOSEN = { labels: "Машина|Car", when: "завтра|tomorrow" };
  const save = { save: "PER.new.saved", leave: "PER.new.leave" };
  const form = ({ name = "", error = "", chosen = {}, steps = "" } = {}) =>
    panel(
      name || error ? field("Дело|Errand", name, error) : blank("Дело|Errand", "Что нужно сделать?|What has to be done?"),
      blank("Заметка|Note", "Добавить|Add"),
    ) +
    rows(chosen) +
    (steps || block(plus("Чек-лист|Checklist", "PER.new.steps"), plus("Взять из шаблона|Take from a template", "PER.templates", "LayoutTemplate")));
  p("", title, () => form());
  p("filled", title, () => form({ name: NAME, chosen: CHOSEN }), "PER.home", save);
  p("busy", title, () => form({ name: "Работа|Work", chosen: { labels: "Работа|Work", when: "вт, 15 июня, 10:00–19:00|Tue, June 15, 10:00–19:00", repeat: "по будням|on weekdays", busy: "on" } }), "PER.home", save);
  p("wrong", title, () => form({ error: "Напишите, что нужно сделать.|Write what needs doing." }));
  p("labels", title, () =>
    sheet(
      "PER.new.filled",
      "Метки|Labels",
      note("Можно выбрать несколько или ни одной.|Choose several or none."),
      block(
        ...LABELS.map(([glyph, name]) => h("errands.pick", glyph, t(name), glyph === "ErCar")),
        plus("Новая метка|New label", "PER.labelNew"),
      ),
      go("Готово|Done", "PER.new.filled"),
    ),
  );
  const days = "Сегодня/Завтра/В понедельник/Без даты|Today/Tomorrow/Monday/No date";
  p("when", title, () =>
    sheet(
      "PER.new.filled",
      "Когда|When",
      choice(days, 1),
      field("Дата|Date", "15.06.2027|06/15/2027"),
      hoursPair("10:00", "19:00", "PER.new.time"),
      h("errands.switch", t("Последний день|The last day"), t("Сделать можно и раньше|It can be done earlier"), false),
      go("Готово|Done", "PER.new.filled"),
    ),
  );
  p("time", title, () =>
    sheet("PER.new.filled", "Время|Time", h("time.wheels"), go("Готово|Done", "PER.new.when"), ghost("Без времени|No time", "PER.new.when")),
  );
  p("who", title, () =>
    sheet(
      "PER.new.filled",
      "Кто делает|Who does it",
      note("Друг увидит дело и сможет взять его или отказаться.|A friend sees the errand and can take it or say no."),
      '<div role="radiogroup">' +
        h("errands.choice", t("Я|Me"), "", true, "PER.new.filled") +
        h("errands.choice", t("Артём|Artem"), "", false, "PER.new.filled") +
        h("errands.choice", t("Катя|Katya"), "", false, "PER.new.filled") +
        "</div>",
      ghost("Закрыть|Close", "PER.new.filled"),
    ),
  );
  p("whoNone", title, () =>
    sheet(
      "PER.new.filled",
      "Кто делает|Who does it",
      note("Дело можно поручить другу. Сначала добавьте друзей.|An errand can be given to a friend. Add friends first."),
      go("Друзья|Friends", "PROFILE.friends"),
      ghost("Закрыть|Close", "PER.new.filled"),
    ),
  );
  p("importance", title, () =>
    sheet(
      "PER.new.filled",
      "Важность|Importance",
      '<div role="radiogroup">' +
        h("errands.choice", t("Низкая|Low"), t("Напомним один раз, в этот день.|We remind you once, on this day."), false, "PER.new.filled") +
        h("errands.choice", t("Обычная|Normal"), t("Напомним в этот день и на следующий.|We remind you on this day and the next one."), true, "PER.new.filled") +
        h(
          "errands.choice",
          t("Высокая|High"),
          t("Напомним за день и потом каждый день, пока не сделано.|We remind you a day before, then daily until it is done."),
          false,
          "PER.new.filled",
        ) +
        "</div>",
      ghost("Закрыть|Close", "PER.new.filled"),
    ),
  );
  p(
    "steps",
    title,
    () =>
      form({
        name: NAME,
        chosen: CHOSEN,
        steps:
          panel(
            heading("Чек-лист|Checklist"),
            h("errands.stepEdit", t("Взять документы|Take the papers"), t("Удалить пункт 1|Remove step 1"), t("Пункт 1|Step 1")),
            h("errands.stepEdit", t("Проверить пробег|Check the mileage"), t("Удалить пункт 2|Remove step 2"), t("Пункт 2|Step 2")),
            plus("Добавить пункт|Add a step", "PER.new.steps"),
          ),
      }),
    "PER.home",
    save,
  );
  p("leave", title, () => leaving("PER.new.filled", "Дело ещё не сохранено.|The errand is not saved yet.", "PER.new.saved", "PER.home"), "PER.home");
  p("saved", perTitle, () => DS.toast(t("Дело добавлено: завтра|Errand added: tomorrow"), { tone }) + perMenu(), "", { tools: perTools });
});

groupOf(29, "PER.repeat", "PER.new.filled", (p) => {
  const title = "Повтор|Repeat";
  const units = "Нет/Дни/Недели/Месяцы/Годы|No/Days/Weeks/Months/Years";
  const save = { save: "PER.new.filled", leave: "PER.new.filled" };
  const often = (value) => h("storage.select", t("Как часто|How often"), t(value));
  const rule = (on, value, more, { after = false, end = "никогда|never" } = {}) =>
    panel(choice(units, on), often(value), more) +
    block(
      h("errands.switch", t("Считать от выполнения|Count from when it is done"), t("Если сделать позже, следующее тоже сдвинется|Done later, the next one moves too"), after),
      leads("", "Закончить|Ends", "", end, "PER.repeat.end"),
    );
  p("none", title, () => panel(choice(units, 0)));
  p(
    "",
    title,
    () =>
      rule(2, "Каждую неделю|Every week", pickTitle("По каким дням|On which days") + choice("пн/вт/ср/чт/пт/сб/вс|Mon/Tue/Wed/Thu/Fri/Sat/Sun", 6)) +
      quiet("Дальше: 20 и 27 июня и 4 июля.|Next: June 20 and 27 and July 4."),
    "PER.new.filled",
    save,
  );
  p(
    "month",
    title,
    () =>
      rule(3, "Каждый месяц|Every month", pickTitle("День месяца|Day of the month") + choice("15-го числа/в 3-й вторник/в последний день месяца|on day 15/on the 3rd Tuesday/on the last day of the month", 0)) +
      quiet("Дальше: 15 июля, 15 августа и 15 сентября.|Next: July 15, August 15 and September 15."),
    "PER.new.filled",
    save,
  );
  p("after", title, () => rule(1, "Через 5 дней после выполнения|5 days after it is done", "", { after: true }), "PER.new.filled", save);
  p("end", title, () =>
    sheet(
      "PER.repeat",
      "Закончить|Ends",
      field("Дата|Date", "31.12.2027|12/31/2027"),
      go("Готово|Done", "PER.repeat"),
      ghost("Не заканчивать|Never end", "PER.repeat"),
    ),
  );
});

groupOf(29, "PER.templates", "PER.new", (p) => {
  const title = "Шаблоны|Templates";
  const how = () => quiet("Любое дело можно сохранить как шаблон в его меню. Метки сохранятся вместе с ним.|Any errand can be kept as a template from its menu. Its labels are kept with it.");
  const LIST = [
    ["Собраться в поездку|Pack for a trip", "5 пунктов|5 steps"],
    ["Пройти техосмотр|Vehicle inspection", "Машина · 3 пункта · каждый год|Car · 3 steps · every year"],
    ["Встретить гостей|Have guests over", "Дом · 6 пунктов|Home · 6 steps"],
  ];
  p("", title, () => block(...LIST.map(([name, detail]) => leads("", name, detail, "", "PER.new.steps"))) + how(), "PER.new", {
    tools: () => jump(DS.barIcon("clean", "Trash", t("Убрать лишние шаблоны|Remove templates")), "PER.templates.clean"),
  });
  p("clean", title, () =>
    block(
      ...LIST.map(([name, detail]) => leads("", name, detail, "", "PER.templates.delete").replace(art.ChevronRight, art.Trash)),
    ),
  "PER.templates");
  p("delete", title, () =>
    confirmAction(
      "Удалить шаблон?|Delete the template?",
      "Созданные из него дела останутся.|The errands made from it stay.",
      "Удалить|Delete",
      "PER.templates",
      "PER.templates.clean",
    ),
  );
  p("empty", title, () => panel(note("Шаблонов пока нет.|No templates yet.")) + how());
});

groupOf(29, "PER.errand", "PER.home", (p) => {
  const title = "Дело|Errand";
  const NAME = ERRANDS.cleaning[0];
  const DAY = "Воскресенье, 20 июня|Sunday, June 20";
  const STEPS = ["Пропылесосить|Vacuum", "Вымыть пол|Wash the floor", "Протереть пыль|Dust", "Почистить ванную|Clean the bathroom", "Сменить постельное бельё|Change the bed linen"];
  const top = (lines, state = {}) =>
    panel(h("errands.title", t(state.name ?? NAME), lines.map((line) => t(line)), state), state.more ?? "");
  const steps = (ready = 2, add = true) =>
    block(
      ...STEPS.map((name, i) => h("errands.step", t(name), i < ready, "PER.errand")),
      add ? plus("Пункт|Step", "PER.errand.step") : "",
    );
  const about = (values = {}) =>
    rows(
      { labels: "Дом|Home", when: "вс, 20 июня|Sun, June 20", repeat: "каждую неделю|every week", ...values },
      "PER.errand",
      leads("", "Заметка|Note", "", "нет|none", "PER.errand.edit"),
    );
  const menu = { tools: perDots("PER.errand.menu") };
  p("", title, () => top([DAY], { tap: "PER.errand.ask" }) + steps() + about(), "PER.label", menu);
  p("step", title, () =>
    top([DAY]) +
    block(
      ...STEPS.map((name, i) => h("errands.step", t(name), i < 2, "PER.errand")),
      h("errands.stepEdit", "", t("Не добавлять|Do not add"), t("Новый пункт|New step")),
    ) +
    about(), "PER.label", menu);
  p("ask", title, () =>
    ask(
      "PER.errand",
      "Отметить дело сделанным?|Mark the errand as done?",
      "В чек-листе осталось 3 пункта.|3 steps of the checklist are left.",
      go("Всё равно сделано|Done anyway", "PER.label.done"),
      ghost("Отмена|Cancel", "PER.errand"),
    ),
  );
  p("menu", title, () =>
    sheet(
      "PER.errand",
      NAME,
      block(
        plus("Изменить дело|Edit the errand", "PER.errand.edit", "Pencil"),
        plus("Сохранить как шаблон|Keep as a template", "PER.errand.kept", "LayoutTemplate"),
        plus("Пропустить этот раз|Skip this time", "PER.errand.skipped", "SkipForward"),
        plus("Удалить|Delete", "PER.errand.delete", "Trash"),
      ),
      ghost("Закрыть|Close", "PER.errand"),
    ),
  );
  p("kept", title, () => DS.toast(t("Шаблон сохранён|Template saved"), { tone }) + top([DAY]) + steps() + about(), "PER.label", menu);
  p("skipped", "Дом|Home", () => undone("Пропущено. Следующее: 27 июня|Skipped. Next: June 27", "PER.errand") + labelRows() + doneRow(8));
  p("delete", title, () =>
    confirmAction(
      "Удалить дело?|Delete the errand?",
      "Повторы тоже прекратятся. Если нужно убрать только этот раз, выберите «Пропустить этот раз».|It will not repeat any more. To drop only this time, choose “Skip this time”.",
      "Удалить|Delete",
      "PER.label",
      "PER.errand",
    ),
  );
  p(
    "edit",
    "Изменить дело|Edit the errand",
    () =>
      panel(field(title, NAME), blank("Заметка|Note", "Добавить|Add"), note("Изменится это дело и все следующие.|This errand and all the next ones change.")) +
      panel(
        heading("Чек-лист|Checklist"),
        ...STEPS.map((name, i) => h("errands.stepEdit", t(name), t("Удалить пункт|Remove step") + " " + (i + 1), t("Пункт|Step") + " " + (i + 1))),
        plus("Добавить пункт|Add a step", "PER.errand.edit"),
      ),
    "PER.errand",
    { save: "PER.errand", leave: "PER.errand.leave" },
  );
  p("leave", "Изменить дело|Edit the errand", () => leaving("PER.errand.edit", "Изменения не сохранены.|The changes are not saved.", "PER.errand", "PER.errand"), "PER.errand");
  p("labels", title, () =>
    sheet(
      "PER.errand",
      "Метки|Labels",
      note("Можно выбрать несколько или ни одной.|Choose several or none."),
      block(...LABELS.map(([glyph, name]) => h("errands.pick", glyph, t(name), glyph === "ErHome")), plus("Новая метка|New label", "PER.labelNew")),
      go("Готово|Done", "PER.errand"),
    ),
  );
  p("when", title, () =>
    sheet(
      "PER.errand",
      "Когда|When",
      note("Перенесётся только этот раз, расписание останется прежним.|Only this time moves, the schedule stays."),
      choice("Сегодня/Завтра/В понедельник|Today/Tomorrow/Monday"),
      field("Дата|Date", "20.06.2027|06/20/2027"),
      hoursPair("", ""),
      h("errands.switch", t("Последний день|The last day"), t("Сделать можно и раньше|It can be done earlier"), false),
      go("Готово|Done", "PER.errand"),
    ),
  );
  // Work only takes up its hours: no circle beside the name.
  p(
    "busy",
    title,
    () =>
      panel('<div class="pl-part"><h2 class="pl-title">' + t("Работа|Work") + "</h2>" + note("Вторник, 15 июня, 10:00–19:00|Tuesday, June 15, 10:00–19:00") + "</div>") +
      block(plus("Чек-лист|Checklist", "PER.errand.step")) +
      about({ labels: "Работа|Work", when: "вт, 15 июня, 10:00–19:00|Tue, June 15, 10:00–19:00", repeat: "по будням|on weekdays", busy: "on" }),
    "PER.home",
    menu,
  );
  p("hours", title, () =>
    sheet(
      "PER.errand.busy",
      "Когда|When",
      note("Перенесётся только этот раз, расписание останется прежним.|Only this time moves, the schedule stays."),
      choice("Сегодня/Завтра/В понедельник|Today/Tomorrow/Monday", 1),
      field("Дата|Date", "15.06.2027|06/15/2027"),
      hoursPair("09:00", "18:00"),
      h("errands.switch", t("И в следующие разы|The next ones too"), t("Новое время останется в расписании|The new hours stay in the schedule"), true),
      go("Готово|Done", "PER.errand.busy"),
    ),
  );
  p("who", title, () =>
    sheet(
      "PER.errand",
      "Кто делает|Who does it",
      note("Друг увидит дело и сможет взять его или отказаться.|A friend sees the errand and can take it or say no."),
      '<div role="radiogroup">' +
        h("errands.choice", t("Я|Me"), "", true, "PER.errand") +
        h("errands.choice", t("Артём|Artem"), "", false, "PER.errand.waiting") +
        h("errands.choice", t("Катя|Katya"), "", false, "PER.errand.waiting") +
        "</div>",
      ghost("Закрыть|Close", "PER.errand"),
    ),
  );
  p("importance", title, () =>
    sheet(
      "PER.errand",
      "Важность|Importance",
      '<div role="radiogroup">' +
        h("errands.choice", t("Низкая|Low"), t("Напомним один раз, в этот день.|We remind you once, on this day."), false, "PER.errand") +
        h("errands.choice", t("Обычная|Normal"), t("Напомним в этот день и на следующий.|We remind you on this day and the next one."), true, "PER.errand") +
        h(
          "errands.choice",
          t("Высокая|High"),
          t("Напомним за день и потом каждый день, пока не сделано.|We remind you a day before, then daily until it is done."),
          false,
          "PER.errand",
        ) +
        "</div>",
      ghost("Закрыть|Close", "PER.errand"),
    ),
  );
  // Given to a friend: whoever has it ticks it. A face stands where the box was.
  const suit = { name: ERRANDS.suit[0], box: false };
  const suitRows = (who) => rows({ when: "завтра|tomorrow", who }, "PER.errand", leads("", "Заметка|Note", "", "нет|none", "PER.errand.edit"));
  p("waiting", title, () => top(["Завтра, 15 июня|Tomorrow, June 15", "Поручено: Катя. Ответа пока нет.|Given to Katya. No answer yet."], suit) + suitRows("Катя|Katya"), "PER.given", menu);
  p("given", title, () => top(["Завтра, 15 июня|Tomorrow, June 15", "Дело у Кати, оно принято.|Katya has accepted it."], suit) + suitRows("Катя|Katya"), "PER.given", menu);
  p(
    "declined",
    title,
    () => top(["Завтра, 15 июня|Tomorrow, June 15", "Катя не может это сделать. Дело снова ваше.|Katya cannot do it. The errand is yours again."], { name: ERRANDS.suit[0] }) + suitRows("я|me"),
    "PER.unlabelled",
    menu,
  );
  // Asked by a friend: two answers, and only what concerns the member.
  const tap = "Починить кран|Mend the tap";
  const friendRows = () =>
    block(leads("", "Когда|When", "", "пт, 18 июня|Fri, June 18", ""), leads("", "Важность|Importance", "", "обычная|normal", "")).replaceAll(art.ChevronRight, "");
  p("asked", title, () =>
    top(["Пятница, 18 июня|Friday, June 18", "Поручение от: Артём|Given by Artem"], {
      name: tap,
      more: j("actions", go("Беру|I will", "PER.errand.accepted") + alt("Не могу|I cannot", "PER.given.empty")),
    }) + friendRows(), "PER.given");
  p("accepted", title, () => top(["Пятница, 18 июня|Friday, June 18", "Поручение от: Артём|Given by Artem"], { name: tap }) + friendRows(), "PER.plans", {
    tools: perDots("PER.errand.back"),
  });
  p("back", title, () =>
    sheet(
      "PER.errand.accepted",
      tap,
      block(plus("Отказаться от дела|Give the errand back", "PER.given.empty", "Undo")),
      ghost("Закрыть|Close", "PER.errand.accepted"),
    ),
  );
  p("done", title, () => top(["Воскресенье, 13 июня|Sunday, June 13", "Сделано 13 июня.|Done June 13."], { name: ERRANDS.shelf[0], done: true }), "PER.done", {
    tools: perDots("PER.errand.reopen"),
  });
  p("reopen", title, () =>
    sheet(
      "PER.errand.done",
      ERRANDS.shelf[0],
      block(
        plus("Вернуть в список|Return to the list", "PER.label", "Undo"),
        plus("Сохранить как шаблон|Keep as a template", "PER.errand.kept", "LayoutTemplate"),
        plus("Удалить|Delete", "PER.done", "Trash"),
      ),
      ghost("Закрыть|Close", "PER.errand.done"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "PER.errand"));
});

const labelForm = (name, on, error = "") =>
  panel(
    name || error ? field("Название|Name", name, error) : blank("Название|Name", "Например, Дача|For example, Garden"),
    h("errands.signs", t("Значок|Sign"), on),
  ) + quiet("Если удалить метку, дела останутся и попадут в «Без метки».|If you delete a label, its errands stay and go to “No label”.");
groupOf(29, "PER.labelNew", "PER.home", (p) => {
  const title = "Новая метка|New label";
  const save = { save: "PER.home", leave: "PER.home" };
  p("", title, () => labelForm("", 0), "PER.home", save);
  p("filled", title, () => labelForm("Дача|Garden", 5), "PER.home", save);
  p("wrong", title, () => labelForm("Дом|Home", 1, "Такая метка уже есть.|There is such a label already."), "PER.home", save);
});
groupOf(29, "PER.labelEdit", "PER.label", (p) =>
  p("", "Изменить метку|Edit label", () => labelForm("Дом|Home", 1), "PER.label", { save: "PER.label", leave: "PER.label" }),
);

groupOf(29, "PER.given", "PER.home", (p) => {
  const title = "Поручения|With friends";
  const asked = () =>
    block(
      dayHead("Просят меня|They ask me", "1"),
      h(
        "errands.asked",
        t("Починить кран|Mend the tap"),
        t("от: Артём, срок: пт, 18 июня|from Artem, by Fri, June 18"),
        go("Беру|I will", "PER.given.taken"),
        alt("Не могу|I cannot", "PER.given.empty"),
        "PER.errand.asked",
      ),
    );
  const mine = (state = "делает Катя, завтра|Katya does it, tomorrow", to = "PER.errand.given") =>
    block(dayHead("Прошу я|I ask them", "1"), leads("", ERRANDS.suit[0], state, "", to));
  listPage(p, "", title, "given", () => asked() + mine());
  listPage(p, "taken", title, "given", () => undone("Дело у вас: пт, 18 июня|It is yours: Fri, June 18", "PER.given") + mine());
  listPage(p, "waiting", title, "given", () => mine("ждёт ответа: Катя, завтра|waiting for Katya, tomorrow", "PER.errand.waiting"));
  listPage(p, "empty", title, "given", () =>
    panel(note("Поручений пока нет. Кто делает дело, выбирают в нём самом.|Nothing here yet. Who does an errand is chosen in the errand.")),
  );
  listPage(p, "alone", title, "given", () =>
    panel(note("Дело можно поручить другу. Сначала добавьте друзей.|An errand can be given to a friend. Add friends first."), alt("Друзья|Friends", "PROFILE.friends")),
  );
  loadingAndError(p, title, "PER.given");
});

groupOf(29, "PER.settings", "PER.home", (p) => {
  const title = "Настройки дел|Errand settings";
  const setting = (name, rule, on, level = "") =>
    h("reminder.setting", tone, "ListTodo", t(name), t(on ? rule : "Отключено|Off"), t(on ? level : ""), on);
  const page = (on) =>
    block(
      leads("Bot", "Перенести список через ИИ|Bring a list in with AI", "", "", "PER.ai"),
      leads("UsersRound", "Друзья|Friends", "Кому можно поручить дело|Whom you can give an errand to", "", "PROFILE.friends"),
    ) +
    panel(
      h("reminder.group", t("По сроку|By a date"), t("Личные дела напоминают о себе по своей дате и важности.|Errands remind of themselves by their day and importance.")),
      setting("Дела|Errands", "Чем важнее, тем чаще|The more important, the more often", on),
    ) +
    panel(
      h("reminder.group", t("По событию|After an event"), t("Когда друг просит вас о деле.|When a friend asks you to do something.")),
      setting("Поручения от друзей|Errands from friends", "Пока друг ждёт ответа|While a friend waits for your answer", on, "Высокая важность|High importance"),
    );
  p("", title, () => page(true));
  p("off", title, () => page(false));
});

// The member carries the request to any assistant and the answer back. LifeBase sends nothing.
groupOf(29, "PER.ai", "PER.settings", (p) => {
  const title = "Через ИИ|With AI";
  const page = ({ copied = false, failed = "", checking = false, manual = "" } = {}) =>
    panel(
      j(
        "step",
        1,
        t("Отправьте запрос ИИ|Send the request to an AI assistant"),
        t("Подойдёт любой помощник. В запросе правила, названия ваших меток и имена друзей.|Any assistant will do. The request holds the rules, the names of your labels and of your friends."),
        actions(
          (copied ? alt : go)(copied && !manual ? "Скопировано|Copied" : "Скопировать запрос|Copy the request", "PER.ai.copied"),
          alt("Скачать файлом|Download as a file", "PER.ai.copied"),
        ) + manual,
      ),
      j(
        "step",
        2,
        t("Расскажите о делах|Tell it about your errands"),
        t("Своими словами, списком или фото записей. Помощник пришлёт ответ в формате JSON: файлом или текстом. LifeBase ему ничего не отправляет, это делаете вы.|In your own words, as a list or as a photo of your notes. The assistant sends back JSON, as a file or a text. LifeBase sends it nothing, you do."),
      ),
      j(
        "step",
        3,
        t("Загрузите ответ|Load the answer"),
        failed ? "" : t("Перед сохранением можно всё проверить и поправить.|You can look everything through before it is saved."),
        (failed ? h("text.error", t(failed)) : "") +
          actions(
            checking ? busy("Выбрать файл|Choose a file") : (copied ? go : alt)("Выбрать файл|Choose a file", "PER.ai.checking"),
            alt("Вставить текст|Paste the text", "PER.ai.paste"),
            failed ? ghost("Скопировать ошибку для помощника|Copy the error for the assistant", "PER.ai.wrong") : "",
          ),
      ),
    );
  p("", title, () => page());
  p("copied", title, () => page({ copied: true }));
  p("copyFailed", title, () =>
    page({
      manual:
        h("text.error", t("Не получилось скопировать. Выделите текст ниже и скопируйте его вручную или скачайте файлом.|Copying did not work. Select the text below and copy it, or download it as a file.")) +
        field("Текст запроса|The request", "Помоги мне перенести дела в LifeBase…|Help me bring my errands into LifeBase…"),
    }),
  );
  p("paste", title, () =>
    sheet(
      "PER.ai.copied",
      "Вставить текст|Paste the text",
      note("Скопируйте ответ целиком. Слова вокруг JSON не мешают.|Copy the whole answer. Words around the JSON do no harm."),
      field("Ответ помощника|The assistant’s answer", "{ &quot;format&quot;: &quot;lifebase.errands&quot;, …"),
      go("Проверить|Check", "PER.ai.checking"),
      ghost("Отмена|Cancel", "PER.ai.copied"),
    ),
  );
  p("checking", title, () => page({ copied: true, checking: true }));
  p("wrong", title, () =>
    page({
      copied: true,
      failed: "JSON обрывается на деле «Полить цветы». Попросите прислать его целиком, лучше файлом.|The JSON breaks off at “Water the flowers”. Ask for all of it, better as a file.",
    }),
  );
  // Everything stays to be corrected; what is not wanted is unticked.
  const read = (name, detail, taken = true, wrong = false) =>
    h("errands.item", t(name), t(detail), "", { taken, late: wrong, open: "PER.errand.edit", tap: "PER.ai.found" });
  p("found", title, () =>
    block(
      dayHead("Найдено 4 дела|4 errands found"),
      read(ERRANDS.meters[0], "Дом · завтра · каждый месяц|Home · tomorrow · every month"),
      read(ERRANDS.cake[0], "Семья · ср, 23 июня|Family · Wed, June 23"),
      read("Забрать посылку|Fetch the parcel", "без даты|no date", false),
      read("Поменять фильтр|Change the filter", "Дата не прочитана.|The date could not be read.", true, true),
    ) +
    panel(
      hint("Исправьте дела с ошибкой или снимите с них отметку.|Correct the errands with an error or untick them."),
      go("Добавить 3 дела|Add 3 errands", "PER.ai.saved"),
      ghost("Загрузить другой ответ|Load another answer", "PER.ai"),
    ),
  );
  p("saved", title, () =>
    panel(
      heading("Готово|Ready"),
      note("Добавлено 3 дела|3 errands added"),
      actions(go("К делам|To the errands", "PER.home"), ghost("Загрузить ещё|Load more", "PER.ai")),
    ),
  );
  p("leave", title, () => leaving("PER.ai.found", "Дела ещё не добавлены.|The errands are not added yet.", "PER.ai.saved", "PER.settings"));
});
