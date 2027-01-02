// The plan of the day: what is to do today by the hour, from every section at once. Every
// name is made up. Today is Monday, June 14, 2027, ten past one.
(() => {
const planTitle = "План дня|Plan of the day";
const planWide = () => matchMedia("(min-width: 960px)").matches;
const planTabs = (on, options = {}) => ({
  tabs: [
    ["День|Day", "PLAN.day"],
    ["Календарь|Calendar", "PLAN.calendar"],
    ["Когда-нибудь|Some day", "PLAN.someday"],
  ],
  on,
  tools: () => (planWide() ? h("bar.action", "Plus", t("Добавить дело|Add an item"), "PER.new") : "") + jump(DS.barIcon("settings", "PlanSettings", t("Настройки плана|Planner settings")), "PLAN.settings"),
  ...options,
});
const planMain = (content, still = false) => {
  if (!still) after += h("fab", t("Добавить дело|Add an item"), "PER.new").replace("app-fab", "app-fab" + (planWide() ? " hidden" : ""));
  return content;
};
const of = { personal: "Личные дела|Errands", storage: "Дом и кухня|Home and kitchen", workouts: "Тренировки|Workouts", watchlist: "Киносписки|Watchlist", expenses: "Траты|Expenses" };
// The same items everywhere: a name, a section, what stands under the name, where it leads.
const ITEMS = {
  dog: ["Выгулять собаку|Walk the dog", "personal", "15 мин|15 min"],
  doctor: ["Отвезти маму к врачу|Take mum to the doctor", "personal", "30 мин · 0 из 2 пунктов|30 min · 0 of 2 steps", { tap: "PLAN.day.steps" }],
  dinner: ["Приготовить: Паста с курицей|Cook: Chicken pasta", "storage", "45 мин · сначала: Докупить сливки|45 min · waits for: Buy cream", { away: "STO.menu", open: "PLAN.item.dinner" }],
  film: ["Шарада|Charade", "watchlist", "2 ч|2 h", { open: "PLAN.item.section" }],
  flowers: ["Полить цветы|Water the flowers", "personal", "10 мин|10 min"],
  workout: ["Сила: спина и плечи|Strength: back and shoulders", "workouts", "45 мин|45 min", { away: "TRAIN.today", open: "PLAN.item.section" }],
  bins: ["Вынести мусор|Take the bins out", "personal", "5 мин|5 min"],
  insurance: ["Продлить страховку|Renew the insurance", "personal", "30 мин · срок: 18 июня, 18:00|30 min · due June 18, 18:00"],
  cream: ["Докупить сливки|Buy cream", "personal", "делает Катя · 20 мин · до 18:45|done by Katya · 20 min · until 18:45", { plain: true, open: "PLAN.item.handed" }],
  shelf: ["Повесить полку в коридоре|Put up the shelf in the hall", "personal", "1 ч|1 h"],
  gift: ["Купить подарок Артёму|Buy a present for Artem", "personal", "1 ч|1 h"],
};
// Under the name: the section in its own colour, then the rest.
const under = (source, detail) => '<span class="plan-source">' + t(of[source]) + "</span> · " + t(detail);
const itemWords = (key) => {
  const [name, source, detail] = ITEMS[key];
  return [t(name), [under(source, detail)], source];
};
const item = (key, options = {}) =>
  h("plan.card", ...itemWords(key), {
    open: "PLAN.item",
    tap: "PLAN.day.done",
    label: t("Готово|Done"),
    ...ITEMS[key][3],
    ...options,
  });
const free = (length, key = "", next = "PLAN.day.placed") =>
  h("plan.free", t(length), key ? t("Поставить сюда: |Put here: ") + t(ITEMS[key][0]) : "", next, "PLAN.slot");
// An errand that only takes up its hours. Today it has a window; on the days ahead it is
// the next time of the errand and leads to it.
const work = (open = "PLAN.item.work") => h("plan.work", t("Работа|Work"), [under("personal", "до 19:00|until 19:00")], open);
const nowLine = ["", () => t("Сейчас 13:10|Now 13:10")];
const line = (rows) => panel(h("plan.line", rows.map(([time, html]) => [time, typeof html === "function" ? html() : html])));
const pileWith = (title, cards, button) =>
  panel('<div class="pl-part"><h2 class="pl-title">' + t(title) + '</h2><div class="pl-list">' + cards.join("") + "</div>" + button + "</div>");
const pile = (title, ...cards) => pileWith(title, cards, "");
const WEEK = () => (en ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["пн", "вт", "ср", "чт", "пт", "сб", "вс"]);
const strip7 = (title, { chosen = 0, first = 14, busy = [0, 1, 2, 5], done = "Сделано 1 из 6|1 of 6 done", part = 17, back = false } = {}) =>
  panel(
    '<div class="pl-part">' +
      h("plan.week", t(title), WEEK().map((name, i) => [name, first + i, busy.includes(i)]), chosen, first === 14 ? 0 : -1, [t("Прошлая неделя|The week before"), t("Следующая неделя|The next week")], "PLAN.day.other") +
      (done ? h("plan.meter", t(done), part) : "") +
      (back ? alt("К сегодняшнему дню|Back to today", "PLAN.day") : "") +
      "</div>",
  );
const TODAY_IS = "Понедельник, 14 июня|Monday, June 14";
const planAsk = () =>
  h(
    "plan.question",
    t("Получилось? Передать показания счётчиков|Is it done? Send the meter readings"),
    t("Вчера · и ещё 1|Yesterday · 1 more after it"),
    go("Сделано|Done", "PLAN.day") + alt("Позже сегодня|Later today", "PLAN.day.placed") + alt("Завтра|Tomorrow", "PLAN.day") + ghost("Уже не нужно|Not needed", "PLAN.day"),
  );
// A phone shows the week first, then the hours, then what has none. A computer puts the
// hours on the left and everything else beside them.
const twoSides = (week, hours, rest, still) =>
  planMain(planWide() ? h("errands.columns", hours, week + rest).replace("er-columns", "pl-columns") : week + hours + rest, still);
const untimed = (...keys) =>
  pileWith("Без времени|Without an hour", keys.map((key) => item(key)), go(art.Spark + t("Разложить по часам|Arrange by the hour"), "PLAN.draft", "soft"));
const handed = () => pile("Делают другие|Done by others", item("cream"));
const planDay = ({ question = false, done = false, placed = false, still = false, rest = untimed("flowers", "workout") } = {}) =>
  twoSides(
    strip7(TODAY_IS, done ? { done: "Сделано 2 из 6|2 of 6 done", part: 33 } : {}),
    (question ? planAsk() : "") +
      line([
        ["08:15", item("dog", { done: true, tap: "PLAN.day" })],
        ["10:00", work()],
        nowLine,
        ["15:00", item("doctor", { done, tap: done ? "PLAN.day" : "PLAN.day.steps" })],
        ...(placed ? [["19:15", item("flowers")]] : [["19:00", free("Свободно 45 мин|45 min free", "flowers")]]),
        ["19:45", item("dinner")],
        ["20:30", free("Свободно 30 мин|30 min free")],
        ["21:00", item("film")],
      ]),
    rest + handed(),
    still,
  );

groupOf(30, "PLAN.day", "", (p) => {
  const day = (suffix, render, options) => p(suffix, planTitle, render, "", planTabs(0, options));
  day("", () => planDay());
  day("question", () => planDay({ question: true }));
  p("steps", planTitle, () =>
    ask(
      "PLAN.day",
      "Отметить дело сделанным?|Mark the errand as done?",
      "В чек-листе осталось 2 пункта.|2 steps of the checklist are left.",
      go("Всё равно сделано|Done anyway", "PLAN.day.done"),
      ghost("Отмена|Cancel", "PLAN.day"),
    ),
  );
  day("done", () => DS.toast(t("Готово|Done"), { tone, action: t("Отменить|Undo"), to: "PLAN.day" }) + planDay({ done: true }));
  day("placed", () =>
    DS.toast(t("Перенесено: сегодня, 19:15|Moved to today, 19:15"), { tone, action: t("Отменить|Undo"), to: "PLAN.day" }) +
    planDay({ placed: true, rest: untimed("workout") }),
  );
  day("empty", () =>
    twoSides(
      strip7("Суббота, 26 июня|Saturday, June 26", { chosen: 5, first: 21, busy: [], done: "", back: true }),
      line([["08:00", free("Свободно 15 ч|15 h free", "shelf")]]),
      "",
    ),
  );
  day("over", () =>
    twoSides(strip7("Воскресенье, 13 июня|Sunday, June 13", { chosen: 6, first: 7, busy: [6], done: "Сделано 2 из 2|2 of 2 done", part: 100, back: true }), panel(note("Ничего не запланировано|Nothing is planned")), pile("Без времени|Without an hour", item("flowers", { done: true }), item("gift", { done: true }))),
  );
  // What repeats stands on its next days too, here work and the bins.
  day("other", () =>
    twoSides(
      strip7("Вторник, 15 июня|Tuesday, June 15", { chosen: 1, done: "Сделано 0 из 3|0 of 3 done", part: 0, back: true }),
      line([
        ["08:00", free("Свободно 2 ч|2 h free", "shelf")],
        ["10:00", work("PER.errand.busy")],
        ["19:00", free("Свободно 1 ч|1 h free")],
        ["20:00", item("dinner")],
        ["20:45", free("Свободно 2 ч 15 мин|2 h 15 min free", "gift")],
      ]),
      pileWith("Без времени|Without an hour", [item("workout"), item("bins", { plain: true, open: "PER.errand" })], go(art.Spark + t("Разложить по часам|Arrange by the hour"), "PLAN.draft", "soft")),
    ),
  );
  // Long names wrap, the night is there when something stands in it, one hour holds several.
  day("long", () => {
    const long = t("Созвониться с поставщиками оборудования и согласовать окончательный график монтажа|Call the suppliers of the equipment and agree on the final schedule of the installation");
    const card = (name, detail, source = "personal") => h("plan.card", name, [under(source, detail)], source, { open: "PLAN.item", tap: "PLAN.day.done", label: t("Готово|Done") });
    return twoSides(
      strip7("Четверг, 17 июня|Thursday, June 17", { chosen: 3, busy: [0, 1, 2, 3, 5], done: "Сделано 0 из 5|0 of 5 done", part: 0, back: true }),
      line([
        ["02:10", card(t("Поезд ночью|The night train"), "1 ч 30 мин|1 h 30 min")],
        ["08:00", h("plan.free", t("Свободно 2 ч|2 h free"), t("Поставить сюда: |Put here: ") + long, "PLAN.day.placed", "PLAN.slot")],
        ["10:00", work("PER.errand.busy")],
        ["10:00", card(long, "1 ч|1 h")],
        ["10:30", card(t("Обед|Lunch"), "30 мин|30 min")],
        ["10:30", card(t("Звонок|A call"), "1 ч|1 h")],
        ["22:30", card(t("Кино|A movie"), "2 ч|2 h", "watchlist")],
      ]),
      untimed("insurance"),
    );
  });
  // For the friend: what was handed over is in their plan at once.
  day("asked", () =>
    twoSides(
      strip7(TODAY_IS, { done: "Сделано 0 из 1|0 of 1 done", part: 0, busy: [0] }),
      line([["10:00", work()], nowLine, ["19:00", free("Свободно 4 ч|4 h free")]]),
      pile(
        "Без времени|Without an hour",
        h("plan.card", t("Докупить сливки|Buy cream"), [t("передано вам: Дима · 20 мин · до 18:45|from Dima · 20 min · until 18:45")], "personal", { open: "PLAN.item.asked", tap: "PLAN.day.done", label: t("Готово|Done") }),
      ),
    ),
  );
  day("loading", () => j("loading"));
  day("error", () => retry("Проверьте подключение.|Check your connection.", "PLAN.day"));
  day(
    "offline",
    () => offline("План виден, для изменений нужен интернет.|You can read the plan, changes need the internet.") + planDay({ still: true, rest: pile("Без времени|Without an hour", item("flowers", { plain: true }), item("workout")) }),
    { tools: () => jump(DS.barIcon("settings", "PlanSettings", t("Настройки плана|Planner settings")), "PLAN.settings") },
  );
});

// A tap on free time: when to start, then what. What does not fit from that time is the last.
groupOf(30, "PLAN.slot", "PLAN.day", (p) => {
  const title = "Поставить дело|Put something here";
  const thing = (name, source, length, long = false) =>
    h("errands.row", "", t(name), t(of[source]) + (long ? t(" · дольше, чем свободно| · longer than the free time") : ""), t(length), "PLAN.day.placed");
  const slot = (time, things, moves = ["PLAN.slot", "PLAN.slot.later"]) =>
    sheet(
      "PLAN.day",
      title,
      note("Свободно с 19:00 до 19:45.|Free from 19:00 until 19:45."),
      h("plan.start", time, [t("Начало|Start"), t("Раньше|Earlier"), t("Позже|Later")], moves, "PLAN.slot.time"),
      '<div class="pl-acts">' + things.join("") + h("errands.row", "Plus", t("Новое личное дело|New errand"), t("Откроется форма «Личных дел»|Opens the form of Errands"), "", "PER.new.filled") + "</div>",
    );
  const flowers = () => thing(ITEMS.flowers[0], "personal", "10 мин|10 min");
  const insurance = (long) => thing(ITEMS.insurance[0], "personal", "30 мин|30 min", long);
  const rest = () => [thing(ITEMS.workout[0], "workouts", "45 мин|45 min", true), thing(ITEMS.gift[0], "personal", "1 ч|1 h", true)];
  p("", title, () => slot("19:00", [flowers(), thing(ITEMS.workout[0], "workouts", "45 мин|45 min"), insurance(false), rest()[1]]));
  p("later", title, () => slot("19:30", [flowers(), insurance(true), ...rest()]));
  p("none", title, () => slot("19:00", []));
  p("time", title, () => sheet("PLAN.slot", "Начало|Start", h("time.wheels", "19:20"), go("Готово|Done", "PLAN.slot.later"), ghost("Отмена|Cancel", "PLAN.slot")));
});

groupOf(30, "PLAN.draft", "PLAN.day", (p) => {
  const title = "Черновик дня|A draft of the day";
  const draft = (without = "", left = "", keys = [["19:15", "flowers"], ["20:40", "insurance"], ["22:00", "gift"]]) =>
    sheet(
      "PLAN.day",
      title,
      note("Пока ничего не изменилось. Снимите отметку с лишнего и примите остальное.|Nothing has moved yet. Untick what you do not want and accept the rest."),
      h("plan.line", keys.map(([time, key]) => [time, h("plan.pick", ...itemWords(key), key !== without, key === without ? "PLAN.draft" : "PLAN.draft.without")])),
      left ? h("text.hint", t("Не поместилось: |Did not fit: ") + t(ITEMS[left][0])) : "",
      go("Принять|Accept", "PLAN.day.placed"),
      ghost("Отмена|Cancel", "PLAN.day"),
    );
  p("", title, () => draft());
  p("without", title, () => draft("gift"));
  p("left", title, () => draft("", "shelf"));
  p("none", title, () =>
    sheet("PLAN.day", title, note("Для этих дел нет свободного времени.|There is no free time for these items."), ghost("Отмена|Cancel", "PLAN.day")),
  );
});

const hint = (text) => h("text.hint", t(text));
const act = (glyph, name, to, value = "") =>
  (value ? h("errands.row", glyph, t(name), "", t(value), to) : h("errands.add", glyph, t(name), to));
const acts = (...rows) => '<div class="pl-acts">' + rows.filter(Boolean).join("") + "</div>";
const drop = (name) => act("Trash", name, "PLAN.day").replace("er-row", "er-row danger");
groupOf(30, "PLAN.item", "PLAN.day", (p) => {
  const title = "Дело|Item";
  const facts = (...lines) => note(lines.map((one) => t(one)).join("<br>"));
  const done = (to = "PLAN.day.done") => go(art.Check + t("Готово|Done"), to);
  const openIn = (section, to) => act("ArrowRight", section, to);
  const later = () => [act("PlanLater", "Позже сегодня|Later today", "PLAN.day.placed"), act("PlanSunrise", "Завтра|Tomorrow", "PLAN.day"), act("Inbox", "Когда-нибудь|Some day", "PLAN.someday")];
  const close = () => ghost("Закрыть|Close", "PLAN.day");
  const step = () => act("Plus", "Добавить, что нужно сначала|Add a step before it", "PLAN.item.step");
  const who = (name = "Я|Me", to = "PLAN.item.hand") => act("UserRound", "Кто делает|Who does it", to, name);
  const skip = () => act("PlanSkip", "Не в этот раз|Not this time", "PLAN.day");
  const own = (...rest) => [openIn("Открыть в разделе «Личные дела»|Open in “Errands”", "PER.errand"), ...later(), act("Pencil", "Изменить время|Change the time", "PLAN.edit"), step(), ...rest];
  p("", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.doctor[0],
      facts("Сегодня, 15:00|Today, 15:00", "Личные дела · 30 мин · 0 из 2 пунктов|Errands · 30 min · 0 of 2 steps", "Взять полис и прошлые анализы|Take the policy and the last tests"),
      done("PLAN.day.steps"),
      acts(...own(who(), skip(), drop("Удалить|Delete"))),
      close(),
    ),
  );
  // Its section marks it done, so there is only the way there.
  p("dinner", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.dinner[0],
      facts("Сегодня, 19:45|Today, 19:45", "Дом и кухня · 45 мин · сначала: Докупить сливки|Home and kitchen · 45 min · waits for: Buy cream"),
      acts(h("errands.row", "Plus", t(ITEMS.cream[0]), t("Катя · нужно сделать|Katya · to do"), "", "")),
      acts(
        openIn("Открыть в разделе «Дом и кухня»|Open in “Home and kitchen”", "STO.menu"),
        later()[0],
        act("Pencil", "Изменить время|Change the time", "PLAN.edit.time"),
        step(),
        skip(),
        drop("Убрать из плана|Take off the plan"),
      ),
      close(),
    ),
  );
  p("section", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.film[0],
      facts("Сегодня, 21:00|Today, 21:00", "Киносписки · 2 ч|Watchlist · 2 h"),
      done("PLAN.day"),
      acts(openIn("Открыть в разделе «Киносписки»|Open in “Watchlist”", "W2"), ...later(), act("Pencil", "Изменить время|Change the time", "PLAN.edit.time"), step(), who(), skip(), drop("Убрать из плана|Take off the plan")),
      close(),
    ),
  );
  // There is nothing to mark, to hand over or to do before it.
  p("work", title, () =>
    sheet(
      "PLAN.day",
      "Работа|Work",
      facts("Сегодня, 10:00|Today, 10:00", "Личные дела · до 19:00|Errands · until 19:00"),
      acts(openIn("Открыть в разделе «Личные дела»|Open in “Errands”", "PER.errand.busy"), act("Pencil", "Изменить время|Change the time", "PLAN.edit"), skip(), drop("Удалить|Delete")),
      close(),
    ),
  );
  p("done", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.dog[0],
      facts("Сегодня, 08:15|Today, 08:15", "Личные дела · 15 мин|Errands · 15 min"),
      go(art.Undo + t("Ещё не сделано|Not done yet"), "PLAN.day", "soft"),
      acts(openIn("Открыть в разделе «Личные дела»|Open in “Errands”", "PER.errand.done"), drop("Удалить|Delete")),
      close(),
    ),
  );
  p("step", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.dinner[0],
      field("Что нужно сделать сначала|What has to be done first", "Докупить сливки|Buy cream"),
      hint("Срок будет за час до самого дела.|It will be due an hour before the item itself."),
      choice("Я/Катя/Артём|Me/Katya/Artem", 1),
      go("Добавить|Add the step", "PLAN.item.dinner"),
      ghost("Отмена|Cancel", "PLAN.item.dinner"),
    ),
  );
  p("hand", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.flowers[0],
      facts("Сегодня|Today", "Личные дела · 10 мин|Errands · 10 min"),
      done(),
      acts(
        ...own(
          '<div class="pl-open">' + who("Я|Me", "PLAN.item") + links(choice("Я/Катя/Артём|Me/Katya/Artem", 0), "PLAN.item", "PLAN.item.handed", "PLAN.item.handed") + "</div>",
          skip(),
          drop("Удалить|Delete"),
        ),
      ),
      close(),
    ),
  );
  // Whoever does it marks it; the owner can still move it or take it back.
  p("handed", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.cream[0],
      facts("Сегодня|Today", "Личные дела · делает Катя · 20 мин · до 18:45|Errands · done by Katya · 20 min · until 18:45"),
      acts(...own(who("Катя|Katya"), drop("Удалить|Delete"))),
      close(),
    ),
  );
  p("declined", title, () =>
    sheet(
      "PLAN.day",
      ITEMS.cream[0],
      facts("Сегодня|Today", "Личные дела · Катя не может · 20 мин · до 18:45|Errands · Katya cannot do it · 20 min · until 18:45", "Ответ: буду дома только ночью|The answer: I am home only at night"),
      done(),
      acts(...own(who(), skip(), drop("Удалить|Delete"))),
      close(),
    ),
  );
  p("asked", title, () =>
    sheet(
      "PLAN.day.asked",
      ITEMS.cream[0],
      facts("Сегодня|Today", "передано вам: Дима · 20 мин · до 18:45|from Dima · 20 min · until 18:45"),
      go("Беру|I will do it", "PLAN.day.asked"),
      go(art.Check + t("Готово|Done"), "PLAN.day.asked", "soft"),
      acts(act("PlanRefuse", "Отказаться|I cannot do it", "PLAN.item.refuse")),
      ghost("Закрыть|Close", "PLAN.day.asked"),
    ),
  );
  p("refuse", title, () =>
    sheet(
      "PLAN.day.asked",
      ITEMS.cream[0],
      field("Почему (необязательно)|Why (optional)", "Буду дома только ночью|I am home only at night"),
      hint("Дело вернётся к тому, кто его передал, вместе с вашим ответом.|The owner will see it, and the item goes back to their plan."),
      go("Отказаться|Give it back", "PLAN.day.asked"),
      ghost("Отмена|Cancel", "PLAN.item.asked"),
    ),
  );
});

const asked7 = (label, items, on = 0) => '<div class="pl-group"><p>' + t(label) + "</p>" + choice(items, on) + "</div>";
const twoFields = (...fields) => '<div class="pl-pair">' + fields.map((one) => "<div>" + one + "</div>").join("") + "</div>";
const titled = (title, ...content) => panel('<h2 class="pl-title">' + t(title) + "</h2>", ...content);
const lengths = (on = 2) => asked7("Сколько займёт|How long", "10 мин/15 мин/30 мин/45 мин/1 ч/1 ч 30 мин/2 ч|10 min/15 min/30 min/45 min/1 h/1 h 30 min/2 h", on);
const whenBlock = (day, start, on) =>
  titled(
    "Когда|When",
    twoFields(...(day === null ? [] : [field("День|Day", day)]), field("Время|Hour", start)),
    hint(
      day === null
        ? "День задаёт раздел, здесь меняется только время.|Its section plans the day, only the hour is chosen here."
        : "Без времени дело ждёт свободного окна, без дня уходит в «Когда-нибудь». Время любое, хоть ночь.|Without an hour it waits for free time, without a day it goes to “some day”. Any hour will do, the night too.",
    ),
    lengths(on),
  );
// Where an item stands and how long it takes. What it is, is changed in its section.
groupOf(30, "PLAN.edit", "PLAN.day", (p) => {
  const save = () => actions(go("Сохранить|Save", "PLAN.day"));
  p("", ITEMS.doctor[0], () => whenBlock("14.06.2027", "15:00", 2) + save());
  p("free", ITEMS.flowers[0], () =>
    whenBlock("14.06.2027", "", 0) +
    titled(
      "Как ставить в план|How to place it",
      asked7("Часть дня|Part of the day", "Любое/Утро/День/Вечер|Any time/Morning/Afternoon/Evening"),
      asked7("Где|Where", "Неважно/Дома/В городе|Anywhere/At home/In the city"),
    ) +
    save(),
  );
  // The day of a dish belongs to the menu.
  p("time", ITEMS.dinner[0], () => whenBlock(null, "19:45", 3) + save());
});

groupOf(30, "PLAN.calendar", "", (p) => {
  const page = (suffix, render) => p(suffix, planTitle, render, "", planTabs(1));
  const head = (name, week) =>
    '<div class="pl-calendar"><div class="pl-head">' +
    DS.button("before", art.PlanBack, "icon", t("Раньше|Before")) + "<h2>" + t(name) + "</h2>" + DS.button("afterIt", art.ChevronRight, "icon", t("Позже|After")) +
    "</div>" +
    links(choice("Месяц/Неделя|Month/Week", week ? 1 : 0), "PLAN.calendar", "PLAN.calendar.week") +
    "</div>";
  const dots = { 1: ["personal"], 4: ["workouts"], 7: ["personal", "storage"], 9: ["workouts"], 11: ["personal"], 13: ["personal", "personal"], 14: ["personal", "workouts", "storage", "watchlist"], 15: ["storage", "workouts"], 16: ["personal", "storage"], 17: ["personal", "watchlist"], 19: ["personal"], 23: ["personal"], 28: ["expenses"] };
  const month = () => Array.from({ length: 35 }, (_, i) => (i === 0 ? [31, true, []] : i > 30 ? [i - 30, true, []] : [i, false, dots[i] ?? []]));
  const list = (title, rows) => panel('<div class="pl-part"><h2 class="pl-title">' + t(title) + "</h2>" + h("plan.line", rows) + "</div>");
  page("", () =>
    planMain(
      panel(head("Июнь 2027|June 2027", false), h("plan.month", WEEK(), month(), 14, "PLAN.calendar")) +
        list(TODAY_IS, [["08:15", item("dog", { done: true })], ["10:00", work()], ["15:00", item("doctor")], ["19:45", item("dinner")], ["21:00", item("film")], [" ", item("flowers")], [" ", item("workout")]]),
    ),
  );
  // A computer has the hours of a week side by side, a phone lists its days.
  page("week", () => {
    const names = [ITEMS.doctor, ITEMS.dinner, ITEMS.film, ITEMS.flowers, ITEMS.workout, ITEMS.gift].map(([name]) => t(name));
    const [doctor, dinner, film, flowers, workout, gift] = names;
    const office = t("Работа|Work");
    const day = WEEK();
    if (!planWide())
      return planMain(
        panel(head("14 – 20 июня|June 14 – 20", true)) +
          list(TODAY_IS, [["10:00", work()], ["15:00", item("doctor")], ["19:45", item("dinner")], ["21:00", item("film")], [" ", item("flowers")]]) +
          list("Вторник, 15 июня|Tuesday, June 15", [["10:00", work("PER.errand.busy")], ["20:00", item("dinner")], [" ", item("workout")]]) +
          list("Среда, 16 июня|Wednesday, June 16", [["10:00", work("PER.errand.busy")], ["19:30", item("gift")]]),
      );
    return planMain(
      panel(
        head("14 – 20 июня|June 14 – 20", true),
        h(
          "plan.grid",
          [
            [day[0] + " 14", true, [[flowers, "personal"], [workout, "workouts"]], [[office, "work", 10, 9, 0, 2], [doctor, "personal", 15, 0.5, 1, 2], [dinner, "storage", 19.75, 0.75], [film, "watchlist", 21, 2]]],
            [day[1] + " 15", false, [[workout, "workouts"]], [[office, "work", 10, 9], [dinner, "storage", 20, 0.75]]],
            [day[2] + " 16", false, [], [[office, "work", 10, 9], [gift, "personal", 19.5, 1, 0, 2], [film, "watchlist", 20, 2, 1, 2]]],
            [day[3] + " 17", false, [[workout, "workouts"]], [[office, "work", 10, 9]]],
            [day[4] + " 18", false, [], [[office, "work", 10, 9, 0, 2], [t(ITEMS.insurance[0]), "personal", 12, 0.5, 1, 2]]],
            [day[5] + " 19", false, [[flowers, "personal"]], [[gift, "personal", 12, 1]]],
            [day[6] + " 20", false, [], []],
          ],
          "PLAN.item",
        ),
      ),
    );
  });
  page("loading", () => j("loading.month"));
  page("error", () => retry("Проверьте подключение.|Check your connection.", "PLAN.calendar"));
});

groupOf(30, "PLAN.someday", "", (p) => {
  const page = (suffix, render) => p(suffix, planTitle, render, "", planTabs(2));
  page("", () =>
    planMain(
      panel(
        note("У этих дел нет дня. План предложит их, когда появится свободное время.|These items have no day. The plan offers them when there is free time."),
        '<div class="pl-list">' + item("insurance") + item("gift") + item("shelf") + "</div>",
      ),
    ),
  );
  page("empty", () => planMain(summary("Здесь пусто|Nothing waits here", "", "Дело без дня ждёт здесь свободного времени.|An item without a day waits here for free time.", "CircleCheck")));
  page("loading", () => j("loading"));
  page("error", () => retry("Проверьте подключение.|Check your connection.", "PLAN.someday"));
});

groupOf(30, "PLAN.settings", "PLAN.day", (p) => {
  const title = "Настройки плана|Planner settings";
  const hours = (wrong = false) =>
    titled(
      "Мои часы|My hours",
      note("Сначала план занимает обычные часы, а ночь берёт, только если больше места нет. Сами вы можете поставить дело на любой час.|Items go into the usual hours first. The night is taken only when nothing else is free. You can put an item at any hour yourself."),
      twoFields(field("Обычно с|Usual hours from", "08:00"), field("до|until", wrong ? "07:00" : "23:00")),
      wrong ? h("text.error", t("Конец должен быть позже начала|The end has to be later than the start")) : "",
      go("Сохранить|Save", "PLAN.settings.saved"),
    );
  const people = (none = false) =>
    titled(
      "Кто помогает|Who helps",
      ...(none
        ? [note("Здесь появятся ваши друзья в LifeBase: им можно будет передавать дела.|Your friends in LifeBase will be here, and you will be able to hand items to them.")]
        : [
            note("Дело можно передать другу. Он сразу увидит его в своём плане и сможет отказаться.|You can hand items to your friends. They see the item at once and can give it back."),
            '<div class="pl-acts">' + h("errands.row", "UserRound", t("Катя|Katya"), "@katya_demo", "", "PROFILE.friends") + h("errands.row", "UserRound", t("Артём|Artem"), "@artem_demo", "", "PROFILE.friends") + "</div>",
          ]),
    );
  p("", title, () => hours() + people());
  p("saved", title, () => toast("Часы сохранены|The hours are saved") + hours() + people());
  p("wrong", title, () => hours(true) + people());
  p("alone", title, () => hours() + people(true));
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "PLAN.settings"));
});
})();
