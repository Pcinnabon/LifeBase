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
  tools: () => (planWide() ? h("bar.action", "Plus", t("Добавить дело|Add an item"), "PLAN.new") : "") + jump(DS.barIcon("settings", "PlanSettings", t("Настройки плана|Planner settings")), "PLAN.settings"),
  ...options,
});
const planMain = (content, still = false) => {
  if (!still) after += h("fab", t("Добавить дело|Add an item"), "PLAN.new").replace("app-fab", "app-fab" + (planWide() ? " hidden" : ""));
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
  insurance: ["Продлить страховку|Renew the insurance", "personal", "30 мин · срок: 18 июня, 18:00|30 min · due June 18, 18:00"],
  cream: ["Докупить сливки|Buy cream", "personal", "делает Катя · 20 мин · до 18:45|done by Katya · 20 min · until 18:45", { plain: true, open: "PLAN.item.handed" }],
  shelf: ["Повесить полку в коридоре|Put up the shelf in the hall", "personal", "1 ч|1 h"],
  gift: ["Купить подарок Артёму|Buy a present for Artem", "personal", "1 ч|1 h"],
  receipts: ["Загрузить чеки|Scan the receipts", "expenses", "10 мин|10 min", { away: "EXP.ai" }],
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
  h("plan.free", t(length), key ? t("Поставить сюда: |Put here: ") + t(ITEMS[key][0]) : "", next);
const work = () => h("plan.work", t("Работа до 19:00|Work until 19:00"));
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
  // What was done brings the next one: receipts come after the shop.
  day("next", () =>
    DS.toast(t("Готово. Следом: Загрузить чеки|Done. Next: Scan the receipts"), { tone, action: t("Отменить|Undo"), to: "PLAN.day" }) +
    planDay({ done: true, rest: untimed("flowers", "receipts") }),
  );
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
  day("other", () =>
    twoSides(
      strip7("Вторник, 15 июня|Tuesday, June 15", { chosen: 1, done: "Сделано 0 из 3|0 of 3 done", part: 0, back: true }),
      line([
        ["08:00", free("Свободно 2 ч|2 h free", "shelf")],
        ["10:00", work()],
        ["19:00", free("Свободно 1 ч|1 h free")],
        ["20:00", item("dinner")],
        ["20:45", free("Свободно 2 ч 15 мин|2 h 15 min free", "gift")],
      ]),
      untimed("workout"),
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
        ["08:00", h("plan.free", t("Свободно 2 ч|2 h free"), t("Поставить сюда: |Put here: ") + long, "PLAN.day.placed")],
        ["10:00", work()],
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
  const own = (...rest) => [openIn("Открыть в разделе «Личные дела»|Open in “Errands”", "PER.errand"), ...later(), act("Pencil", "Изменить|Change", "PLAN.edit"), step(), ...rest];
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
const whenBlock = (day, start, wrong = "", withLength = true) =>
  titled(
    "Когда|When",
    twoFields(field("День|Day", day, wrong), field("Время|Hour", start)),
    hint("Без времени дело ждёт свободного окна, без дня уходит в «Когда-нибудь». Время любое, хоть ночь.|Without an hour it waits for free time, without a day it goes to “some day”. Any hour will do, the night too."),
    withLength ? lengths() : "",
  );
const itemForm = ({ name = "", missing = "", start = "", day = "14.06.2027", noDay = "", submit = "Добавить в план|Add to the plan", to = "PLAN.day" } = {}) =>
  panel(field("Что сделать|What to do", name, missing), field("Заметка|Note", ""), asked7("Тип|Type", "Задача/Событие/Повтор/Работа/Напоминание|Task/Event/Routine/Work/Reminder")) +
  whenBlock(day, start, noDay) +
  (start
    ? ""
    : titled(
        "Как ставить в план|How to place it",
        asked7("Часть дня|Part of the day", "Любое/Утро/День/Вечер|Any time/Morning/Afternoon/Evening"),
        asked7("Важность|Importance", "Подождёт/Обычное/Важное|Can wait/Normal/Important", 1),
        asked7("Где|Where", "Неважно/Дома/В городе|Anywhere/At home/In the city"),
        field("Не позже|Not later than", ""),
      )) +
  actions(go(submit, to));
groupOf(30, "PLAN.new", "PLAN.day", (p) => {
  const title = "Новое дело|New item";
  const what = (on) => panel(links(choice("Дело/Фильм|An errand/A movie", on), "PLAN.new", "PLAN.new.film"));
  p("", title, () => what(0) + itemForm());
  p("hour", title, () => what(0) + itemForm({ name: ITEMS.gift[0], start: "19:30" }));
  p("wrong", title, () =>
    what(0) + itemForm({ missing: "Напишите, что сделать|Say what to do", day: "", start: "19:30", noDay: "Для времени нужен день|An hour needs a day" }),
  );
  p("film", title, () =>
    what(1) +
    panel(
      asked7("Список|Watchlist", "Кино по пятницам/Детское|Friday movies/For children"),
      DS.home("bar.search", t("Найти название|Find a title")),
      choice("Шарада/Объезд/Леди-призрак|Charade/Detour/Phantom Lady", 0),
    ) +
    whenBlock("14.06.2027", "21:00", "", false) +
    actions(go("Добавить в план|Add to the plan", "PLAN.day")),
  );
  p("noLists", title, () =>
    what(1) + panel(note("Сначала создайте список просмотра, тогда фильмы из него можно ставить в план|Create a watchlist first, then its titles can be put here")),
  );
});
groupOf(30, "PLAN.edit", "PLAN.day", (p) => {
  const title = "Изменить дело|Change the item";
  p("", title, () => itemForm({ name: ITEMS.doctor[0], start: "15:00", submit: "Сохранить|Save" }));
  // The name belongs to the section, the day to its menu: only the hour is chosen here.
  p("time", title, () =>
    titled(
      "Когда|When",
      twoFields(field("Время|Hour", "19:45")),
      hint("День задаёт раздел, здесь меняется только время.|Its section plans the day, only the hour is chosen here."),
      lengths(3),
    ) + actions(go("Сохранить|Save", "PLAN.day")),
  );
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
        list(TODAY_IS, [["08:15", item("dog", { done: true })], ["15:00", item("doctor")], ["19:45", item("dinner")], ["21:00", item("film")], [" ", item("flowers")], [" ", item("workout")]]),
    ),
  );
  // A computer has the hours of a week side by side, a phone lists its days.
  page("week", () => {
    const names = [ITEMS.doctor, ITEMS.dinner, ITEMS.film, ITEMS.flowers, ITEMS.workout, ITEMS.gift].map(([name]) => t(name));
    const [doctor, dinner, film, flowers, workout, gift] = names;
    const day = WEEK();
    if (!planWide())
      return planMain(
        panel(head("14 – 20 июня|June 14 – 20", true)) +
          list(TODAY_IS, [["15:00", item("doctor")], ["19:45", item("dinner")], ["21:00", item("film")], [" ", item("flowers")]]) +
          list("Вторник, 15 июня|Tuesday, June 15", [["20:00", item("dinner")], [" ", item("workout")]]) +
          list("Среда, 16 июня|Wednesday, June 16", [["19:30", item("gift")]]),
      );
    return planMain(
      panel(
        head("14 – 20 июня|June 14 – 20", true),
        h(
          "plan.grid",
          [
            [day[0] + " 14", true, true, [[flowers, "personal"], [workout, "workouts"]], [[doctor, "personal", 15, 0.5], [dinner, "storage", 19.75, 0.75], [film, "watchlist", 21, 2]]],
            [day[1] + " 15", false, true, [[workout, "workouts"]], [[dinner, "storage", 20, 0.75]]],
            [day[2] + " 16", false, true, [], [[gift, "personal", 19.5, 1, 0, 2], [film, "watchlist", 20, 2, 1, 2]]],
            [day[3] + " 17", false, true, [[workout, "workouts"]], []],
            [day[4] + " 18", false, true, [], [[t(ITEMS.insurance[0]), "personal", 12, 0.5]]],
            [day[5] + " 19", false, false, [[flowers, "personal"]], [[gift, "personal", 12, 1]]],
            [day[6] + " 20", false, false, [], []],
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
      twoFields(field("Работа с|Work from", "10:00"), field("до|until", "19:00")),
      j("choices", WEEK(), [0, 1, 2, 3, 4]),
      wrong ? h("text.error", t("Конец должен быть позже начала|The end has to be later than the start")) : "",
      go("Сохранить|Save", "PLAN.settings.saved"),
    );
  const pairs = () =>
    titled(
      "Одно за другим|One after another",
      note("Когда первое дело сделано, в плане появляется следующее.|When the first item is done, the next one appears in the plan."),
      '<div class="pl-acts">' + h("errands.switch", t("Загрузить чеки|Scan the receipts"), t("после дела из раздела «Дом и кухня»|after an item from “Home and kitchen”"), true) + "</div>",
      alt("Добавить пару|Add a pair", "PLAN.settings.pair"),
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
  p("", title, () => hours() + pairs() + people());
  p("saved", title, () => toast("Часы сохранены|The hours are saved") + hours() + pairs() + people());
  p("wrong", title, () => hours(true) + pairs() + people());
  p("alone", title, () => hours() + pairs() + people(true));
  p("pair", title, () =>
    sheet(
      "PLAN.settings",
      "Одно за другим|One after another",
      asked7("Когда сделано дело из раздела|When this is done", "Дом и кухня/Тренировки/Личные дела|Home and kitchen/Workouts/Errands"),
      field("Тогда сделать|Then do", "Разобрать покупки|Put the shopping away"),
      asked7("Раздел нового дела|Section of the new item", "Личные дела/Траты|Errands/Expenses"),
      go("Сохранить|Save", "PLAN.settings"),
      ghost("Отмена|Cancel", "PLAN.settings"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "PLAN.settings"));
});
})();
