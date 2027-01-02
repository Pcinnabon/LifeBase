// Home and kitchen, the first part: what is at home, the shopping list, the scanner and the
// purchases that come from receipts. Every name and shop is made up. Today is June 14, 2027.
const stoTitle = "Дом и кухня|Home and kitchen";
// Two halves of the section take the place of its title, each has its own tabs.
const stoPage = (half, on, toBuy = 6) => ({
  half,
  parts: [
    ["Склад|Storage", "STO.overview"],
    ["Кухня|Kitchen", "STO.menu"],
  ],
  on,
  tabs: half
    ? [
        ["Меню|Menu", "STO.menu"],
        ["Рецепты|Recipes", "STO.recipes"],
      ]
    : [
        ["Обзор|Overview", "STO.overview"],
        ["Запасы|At home", "STO.stock"],
        ["Купить|To buy", "STO.buy", toBuy || undefined],
        ["Заказы|Orders", "STO.orders", 2],
      ],
  tools: () => jump(DS.barIcon("settings", "Settings", t("Настройки|Settings")), "STO.settings"),
});
// One of two to four short answers side by side.
const segments = (options, on = -1, ...targets) =>
  links(
    '<div class="group" role="group">' +
      t(options)
        .split("/")
        .map((label, i, all) => DS.option("seg" + seq++, label, i === on, all.length < 4))
        .join("") +
      "</div>",
    ...targets,
  );
const hint = (text) => h("text.hint", t(text));
const bad = (text) => h("text.error", t(text));
const pair = (first, second) => h("storage.pair", first, second);
/** When to buy and up to how much, with one sentence under both. */
const range = (least, most, about, error = "", unit = "шт|pcs") => {
  const name = (one) => one.split("|").map((word, i) => word + ", " + unit.split("|")[i]).join("|");
  const fields = h("storage.range", field(name("Минимум|Minimum"), least), field(name("Максимум|Maximum"), most));
  return (error ? fields.replace("<input", '<input aria-invalid="true"') : fields) + (error ? bad(error) : hint(about));
};
const RUN_OUT = "Когда закончится, товар попадёт в «Купить».|With nothing left, it goes to the shopping list.";
const item = (name, detail, value, state = {}) =>
  h("storage.item", t(name), t(detail), t(value), state);
// Only the member knows whether there is some: nothing is written off by a guess.
const isLeft = (name, from) =>
  h("storage.question", name ? t(name) : "", t("Обычно 800 г раз в месяц, последний раз 40 дней назад. Ещё есть?|Usually 800 g once a month, last time 40 days ago. Is there any left?"), [
    [t("Есть|Yes"), from + ".later"],
    [t("Закончилось|Run out"), from + ".gone"],
    [t("Больше не нужно|Not needed any more"), from + ".never"],
  ]);
// What is said after an answer or after "Run out": where the thing is now.
const NOW = {
  later: "Хорошо, спрошу позже|All right, I’ll ask later",
  gone: "Закончилось. Теперь это в «Купить»|Run out. It is in To buy now",
  goneOrder: "Закончилось. Теперь это в «Заказах»|Run out. It is in Orders now",
  goneOnly: "Закончилось. Это в «Запасах», под кнопкой «Закончилось»|Run out. It is in At home, under Run out",
  never: "Больше не спрошу. Вернуть вопрос можно в данных товара|I won’t ask again. You can turn the question on in the details of the product",
};
const stoRow = (glyph, name, detail, value, to) =>
  h("storage.row", glyph, t(name), t(detail), t(value), to);
const portions = (value) =>
  h("storage.portions", t("Порций|Portions"), value, [
    t("Меньше порций|Fewer portions"),
    t("Больше порций|More portions"),
  ]);
const FOOD = [
  ["Milk", "Молочное и яйца|Dairy and eggs"],
  ["Beef", "Мясо и рыба|Meat and fish"],
  ["Salad", "Овощи и фрукты|Vegetables and fruit"],
  ["Croissant", "Хлеб и выпечка|Bread and pastry"],
  ["Wheat", "Бакалея|Groceries"],
  ["CupSoda", "Напитки|Drinks"],
  ["Snowflake", "Заморозка|Frozen"],
  ["SprayCan", "Бытовая химия|Cleaning"],
  ["Bath", "Гигиена|Hygiene"],
];
const foodCategory = (on = -1) =>
  pickTitle("Категория|Category") +
  // The last one turns into a small field in its own place.
  h("storage.categories", [...FOOD, ["Plus", "Своя|Your own"]].map(([glyph, name]) => [glyph, t(name)]), on);
const HOW = "Штуки/Вес/Объём/На глаз|Pieces/Weight/Volume/By eye";
// What the others at home see of a receipt is said where the receipt is sorted.
const SEEN =
  "Цены и магазин видите только вы. Названия, количество и день покупки видят все, кто ведёт склад с вами.|Only you see the prices and the shop. The names, the amounts and the day are seen by everybody who keeps this storage with you.";

const milk = (state) => item("Молоко|Milk", "До 18 июня|Until June 18", "1,2 л|1.2 l", { next: "STO.item", ...state });
const rice = (to = "STO.item.level") => item("Рис|Rice", "", "Мало|Low", { low: true, next: to });
const eggs = () => item("Яйца|Eggs", "До 30 июня|Until June 30", "4 шт|4 pcs", { low: true });

groupOf(27, "STO.overview", "", (p) => {
  const nav = stoPage(0, 0);
  const ending = () =>
    panel(
      heading("Заканчивается|Running out"),
      rice(),
      item("Средство для посуды|Dish soap", "", "Мало|Low", { low: true }),
      eggs(),
      alt("К списку покупок|To the shopping list", "STO.buy"),
    );
  const page = ({ calm = false, asks = true } = {}) =>
    panel(
      summary(
        "15 товаров|15 things",
        "",
        calm ? "Ничего не портится и не заканчивается.|Nothing spoils or runs out." : "3 заканчиваются|3 run out",
      ),
      actions(go("Добавить товары|Add things", "STO.overview.add")),
    ) +
    (calm
      ? ""
      : h(
          "expense.ask",
          t("6 товаров из чека ждут ответа|6 products of a receipt wait for an answer"),
          t("Скажите один раз, что это, дальше запомню.|Say once what it is, and I’ll remember."),
          t("Разобрать|Sort out"),
          "STO.receipts",
          tone,
        ) +
        task("3 скоро испортятся|3 spoil soon", "Куриное филе, Сметана, Огурцы|Chicken fillet, Sour cream, Cucumbers", "STO.menu", "ChefHat") +
        (asks
          ? j(
              "split",
              panel(heading("Проверьте, осталось ли|Is there any left?"), isLeft("Овсяные хлопья|Oat flakes", "STO.overview")),
              ending(),
            )
          : ending()));
  p("", stoTitle, () => page(), "", nav);
  p("calm", stoTitle, () => page({ calm: true }), "", stoPage(0, 0, 0));
  for (const answer of ["later", "gone", "never"]) {
    p(answer, stoTitle, () => toast(NOW[answer]) + page({ asks: false }), "", stoPage(0, 0, answer === "gone" ? 7 : 6));
  }
  p("offline", stoTitle, () => offline("Показана сохранённая копия|This is a saved copy") + page(), "", nav);
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.overview"), "", nav);
  p(
    "first",
    stoTitle,
    () =>
      outcome(
        "Shelf",
        "Что есть дома?|What is at home?",
        "",
        "Добавьте то, что есть дома: буду следить за остатками и составлю список покупок.|Add what is at home: I’ll keep count of what is left and make the shopping list.",
        go("Добавить товары|Add things", "STO.overview.add"),
        alt("Взять чеки за неделю|Take the week’s receipts", "STO.overview.taken"),
      ),
    "",
    stoPage(0, 0, 0),
  );
  p(
    "taken",
    stoTitle,
    () => toast("Взято 2 чека|2 receipts taken in") + page(),
    "",
    nav,
  );
  p(
    "noReceipts",
    stoTitle,
    () =>
      toast("Чеков за неделю в разделе «Траты» нет|Expenses has no receipts of this week") +
      outcome(
        "Shelf",
        "Что есть дома?|What is at home?",
        "",
        "Добавьте то, что есть дома: буду следить за остатками и составлю список покупок.|Add what is at home: I’ll keep count of what is left and make the shopping list.",
        go("Добавить товары|Add things", "STO.overview.add"),
        alt("Взять чеки за неделю|Take the week’s receipts", "STO.overview.taken"),
      ),
    "",
    stoPage(0, 0, 0),
  );
  // The receipts do the most of the work, so the window says that first.
  p("add", stoTitle, () =>
    card(
      "STO.overview",
      "Добавить товары|Add things",
      note(
        "Товары из чеков, добавленных в «Траты», попадают сюда сами. Не добавляйте их ещё раз, иначе они посчитаются дважды.|Things from the receipts added in Expenses get here by themselves. Do not add them again, or they will count twice.",
      ),
      task("Сканировать штрихкоды|Scan bar codes", "Наводите камеру на товары подряд|Point the camera at one thing after another", "STO.scan", "Barcode"),
      task("Вписать вручную|Type it in", "Для того, на чём нет штрихкода|For what has no bar code", "STO.new", "PencilLine"),
    ),
  );
});

groupOf(27, "STO.stock", "", (p) => {
  const nav = stoPage(0, 1);
  const top = (gone = false, found = "") =>
    panel(
      search("Найти продукт|Find a product", found),
      segments("Есть дома/Закончилось|At home/Run out", gone ? 1 : 0, "STO.stock", "STO.stock.gone"),
    );
  const shelf = (name, ...items) => panel(heading(name), ...items);
  const rest = () =>
    shelf(
      "Овощи и фрукты|Vegetables and fruit",
      item("Свёкла|Beetroot", "Хватит примерно на 6 дней|Lasts about 6 days", "1,4 кг|1.4 kg"),
      item("Лук|Onions", "", "600 г|600 g"),
      item("Огурцы|Cucumbers", "До 16 июня|Until June 16", "400 г|400 g"),
    ) +
    shelf(
      "Хлеб и выпечка|Bread and pastry",
      item("Хлеб|Bread", "Был годен до 13 июня|Was good until June 13", "1 шт|1 pc", { past: true }),
    ) +
    shelf(
      "Бакалея|Groceries",
      item("Гречка|Buckwheat", "", "Есть|Enough"),
      item("Макароны|Pasta", "2 шт по 450 г и открытая, 200 г|2 of 450 g and an open one, 200 g", "1,1 кг|1.1 kg"),
      rice(),
    ) +
    shelf("Бытовая химия|Cleaning", item("Средство для посуды|Dish soap", "", "Мало|Low", { low: true }));
  const page = () =>
    top() +
    shelf(
      "Молочное и яйца|Dairy and eggs",
      item("Кефир|Kefir", "8 шт по 450 мл · До 24 июня|8 of 450 ml · Until June 24", "3,6 л|3.6 l", { next: "STO.item.packs" }),
      milk(),
      item("Сметана|Sour cream", "До 15 июня|Until June 15", "180 г|180 g"),
      item("Сыр|Cheese", "До 30 июня|Until June 30", "150 г|150 g"),
      eggs(),
    ) +
    shelf("Мясо и рыба|Meat and fish", item("Куриное филе|Chicken fillet", "До 15 июня|Until June 15", "820 г|820 g")) +
    rest();
  p("", stoTitle, page, "", nav);
  p(
    "gone",
    stoTitle,
    () =>
      top(true) +
      shelf("Молочное и яйца|Dairy and eggs", item("Творог|Cottage cheese", "", "Нет|None", { low: true })) +
      shelf(
        "Бакалея|Groceries",
        item("Мука|Flour", "", "Нет|None"),
        item("Сахар|Sugar", "", "Нет|None", { low: true }),
      ),
    "",
    nav,
  );
  p(
    "goneEmpty",
    stoTitle,
    () => top(true) + panel(hint("Пока ничего не закончилось.|Nothing has run out yet.")),
    "",
    nav,
  );
  p("found", stoTitle, () => top(false, "мол|mil") + shelf("Молочное и яйца|Dairy and eggs", milk()), "", nav);
  p(
    "nothing",
    stoTitle,
    () =>
      nothing(
        "Найти продукт|Find a product",
        "ананас|pineapple",
        "Проверьте название или заведите новый товар.|Check the name or add a new thing.",
        go("Добавить «ананас»|Add “pineapple”", "STO.new"),
        alt("Показать всё|Show everything", "STO.stock"),
      ),
    "",
    nav,
  );
  // A household keeps up to 1000 things: they come by 200, the categories stay whole.
  p("more", stoTitle, () => top() + rest() + actions(alt("Показать ещё · 120|Show more · 120", "STO.stock")), "", nav);
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.stock"), "", nav);
});

// The card of a thing: how much there is, what has changed, and where it all came from.
groupOf(27, "STO.item", "STO.stock", (p) => {
  const KIND = "Пополнить/Списать/Остаток|Top up/Use/What is left";
  const kinds = (on) => segments(KIND, on, "STO.item.add", "STO.item", "STO.item.set");
  const left = (value, ...facts) =>
    h("storage.left", t(value), facts.map((fact) => t(fact)));
  // The sign of settings stands beside the cross: a pencil was taken for a field.
  const itemCard = (name, ...content) =>
    over("STO.stock", h("sheet", t(name), content.join(""), t("Закрыть|Close"), ["Settings", t("Изменить|Edit"), "STO.item.edit"]));
  const entry = (value, detail) =>
    h("storage.entry", t(value), t(detail), t("Отменить запись|Take this back"), "STO.item.undo");
  const history = () =>
    heading("История|History") +
    entry("−800 мл|−800 ml", "Вручную · сегодня · Лена|By hand · today · Lena") +
    entry("+2 л|+2 l", "По чеку · 12 июня · Артём|By a receipt · June 12 · Artem") +
    entry("−450 мл|−450 ml", "Приготовлено: Омлет с сыром · 11 июня · Лена|Cooked: Cheese omelette · June 11 · Lena");
  const codes = (pack = "В упаковке 1 л|1 l in a package") =>
    heading("Штрихкоды|Bar codes") +
    h("storage.code", "4870000000012", t(pack), t("Убрать штрихкод|Remove the bar code")) +
    alt("Связать штрихкод|Link a bar code", "STO.scan.link");
  const list = () => alt("В список покупок|To the shopping list", "STO.item.listed");
  const milkCard = (...change) =>
    itemCard(
      "Молоко|Milk",
      left("1,2 л|1.2 l", "Молочное и яйца|Dairy and eggs", "Хватит примерно на 2 дня|Lasts about 2 days", "Обычно 2 л раз в неделю, последний раз 2 дня назад.|Usually 2 l once a week, last time 2 days ago.", "До 18 июня|Until June 18"),
      ghost("Добавить фото|Add a photo", "STO.item.photo"),
      ...change,
      list(),
      history(),
      codes(),
      hint("В чеках: Молоко «Луговое» 2,5 % 1 л|In receipts: Meadow milk 2.5% 1 l"),
    );
  const take = () => [
    kinds(1),
    hint("Съели или потратили: вычтется из того, что есть.|Eaten or used: it is taken from what there is."),
    field("Сколько, мл|How much, ml", "200"),
    go("Записать|Record", "STO.item.saved"),
    alt("Закончилось|Run out", "STO.item.gone"),
  ];
  p("", stoTitle, () => milkCard(...take()));
  p("add", stoTitle, () =>
    milkCard(
      kinds(0),
      hint("Купили ещё: прибавится к тому, что есть.|More was bought: it is added to what there is."),
      pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "1000")),
      hint("Всего 2 л|2 l in all"),
      field("Годен до|Good until", "24.06.2027|06/24/2027"),
      go("Записать|Record", "STO.item.saved"),
    ),
  );
  p("set", stoTitle, () =>
    milkCard(
      kinds(2),
      hint("Сколько есть на самом деле: заменит прежнее количество.|How much there really is: it replaces the former amount."),
      field("Сколько, мл|How much, ml", "900"),
      go("Записать|Record", "STO.item.saved"),
      alt("Закончилось|Run out", "STO.item.gone"),
    ),
  );
  p("wrong", stoTitle, () =>
    milkCard(
      kinds(1),
      hint("Съели или потратили: вычтется из того, что есть.|Eaten or used: it is taken from what there is."),
      field("Сколько, мл|How much, ml", "литр|a litre", "Введите число, например 900 или 1,5 л|Enter a number, such as 900 or 1.5 l"),
      inert("Записать|Record"),
      alt("Закончилось|Run out", "STO.item.gone"),
    ),
  );
  // Many packages: one of them is what usually goes.
  p("packs", stoTitle, () =>
    itemCard(
      "Кефир|Kefir",
      left(
        "3,6 л|3.6 l",
        "8 шт по 450 мл|8 of 450 ml",
        "1,8 л до 16 июня|1.8 l until June 16",
        "1,8 л до 24 июня|1.8 l until June 24",
      ),
      kinds(1),
      hint("Съели или потратили: вычтется из того, что есть.|Eaten or used: it is taken from what there is."),
      field("Сколько, мл|How much, ml", "450"),
      go("Записать|Record", "STO.item.saved"),
      alt("Закончилось|Run out", "STO.item.gone"),
      task("Когда покупать|When to buy", "Когда останется 4 шт, докупить до 12 шт по 450 мл.|With 4 pcs left, buy up to 12 of 450 ml.", "STO.minimum", "Cart"),
      list(),
      heading("История|History"),
      entry("+3,6 л|+3.6 l", "По штрихкоду · сегодня · Лена|By a bar code · today · Lena"),
      codes("В упаковке 450 мл|450 ml in a package"),
    ),
  );
  // Nobody weighs rice: enough, low or none.
  p("level", stoTitle, () =>
    itemCard(
      "Рис|Rice",
      left("Мало|Low"),
      segments("Есть/Мало/Нет|Enough/Low/None", 1),
      list(),
      heading("История|History"),
      entry("Стало «Мало»|Now: Low", "Приготовлено: Суп с рисом · 13 июня · Артём|Cooked: Rice soup · June 13 · Artem"),
      entry("Стало «Есть»|Now: Enough", "По чеку · 2 июня · Лена|By a receipt · June 2 · Lena"),
      heading("Штрихкоды|Bar codes"),
      alt("Связать штрихкод|Link a bar code", "STO.scan.link"),
    ),
  );
  // One photo of a thing: everybody at home sees which one to buy.
  p("photo", stoTitle, () =>
    itemCard(
      "Молоко|Milk",
      left("1,2 л|1.2 l", "Молочное и яйца|Dairy and eggs", "Хватит примерно на 2 дня|Lasts about 2 days", "Обычно 2 л раз в неделю, последний раз 2 дня назад.|Usually 2 l once a week, last time 2 days ago.", "До 18 июня|Until June 18"),
      h("storage.photo", "Milk", t("Убрать фото|Remove the photo"), "STO.item.photoRemove"),
      ...take(),
      list(),
      history(),
    ),
  );
  p("photoWrong", stoTitle, () =>
    itemCard(
      "Молоко|Milk",
      left("1,2 л|1.2 l", "Молочное и яйца|Dairy and eggs"),
      ghost("Добавить фото|Add a photo", "STO.item.photo"),
      bad("Не получилось прочитать картинку. Подойдут JPEG, PNG и WebP.|Could not read the picture. JPEG, PNG and WebP will do."),
      ...take(),
    ),
  );
  p("photoRemove", stoTitle, () =>
    confirmAction(
      "Убрать фото?|Remove the photo?",
      "«Молоко» останется на складе без фото.|“Milk” stays in the storage without a photo.",
      "Убрать фото|Remove the photo",
      "STO.item",
      "STO.item.photo",
      "primary",
      "STO.stock",
    ),
  );
  p("undo", stoTitle, () =>
    ask(
      "STO.stock",
      "Отменить запись?|Take this back?",
      "Остаток пересчитается без неё.|The amount is counted without it.",
      go("Отменить запись|Take it back", "STO.item.saved"),
      ghost("Оставить|Keep", "STO.item"),
    ),
  );
  p("saved", stoTitle, () => toast("Сохранено|Saved") + journeys.find((one) => one.id === "STO.stock").render(), "", stoPage(0, 1));
  // It leaves the page behind the card, so the message says where it is now.
  for (const way of ["gone", "goneOrder", "goneOnly"]) {
    p(way, stoTitle, () => toast(NOW[way]) + journeys.find((one) => one.id === "STO.stock").render(), "", stoPage(0, 1, way === "gone" ? 7 : 6));
  }
  p("question", stoTitle, () =>
    itemCard(
      "Овсяные хлопья|Oat flakes",
      left("800 г|800 g", "Бакалея|Groceries"),
      isLeft("", "STO.overview"),
      ghost("Добавить фото|Add a photo", "STO.item.photo"),
      kinds(1),
      hint("Съели или потратили: вычтется из того, что есть.|Eaten or used: it is taken from what there is."),
      field("Сколько, г|How much, g", ""),
      inert("Записать|Record"),
      alt("Закончилось|Run out", "STO.item.gone"),
      list(),
      heading("История|History"),
      entry("+800 г|+800 g", "По чеку · 5 мая · Лена|By a receipt · May 5 · Lena"),
      entry("+800 г|+800 g", "По чеку · 4 апреля · Артём|By a receipt · April 4 · Artem"),
      entry("+800 г|+800 g", "По чеку · 5 марта · Лена|By a receipt · March 5 · Lena"),
    ),
  );
  p("listed", stoTitle, () => toast("Добавлено в список|Added to the list") + journeys.find((one) => one.id === "STO.stock").render(), "", stoPage(0, 1, 7));
  p("loading", stoTitle, () => card("STO.stock", "Молоко|Milk", j("loading")));
  p("error", stoTitle, () =>
    card(
      "STO.stock",
      "Молоко|Milk",
      bad("Не получилось открыть. Проверьте подключение.|Could not open it. Check your connection."),
      go("Повторить|Try again", "STO.item"),
    ),
  );
  const edit = (how, ...amount) =>
    sheet(
      "STO.stock",
      "Изменить|Edit",
      field("Название|Name", "Молоко|Milk"),
      pickTitle("Как считать|How to count"),
      segments(HOW, how, "STO.item.recount", "STO.item.edit", "STO.item.edit", "STO.item.recount"),
      ...amount,
      field("Сколько дней хранится|Keeps for, days", "6"),
      hint("Пусто, если не портится. В заморозке не считается.|Empty if it does not spoil. Not counted for frozen food."),
      h(
        "expense.remember",
        t("Спрашивать, осталось ли|Ask whether there is some left"),
        t("Если вы давно это не покупали, напомню проверить.|If you have not bought it for a while, I’ll remind you to check."),
        true,
        tone,
      ),
      go("Сохранить|Save", "STO.item.saved"),
      ghost("Отмена|Cancel", "STO.item"),
      del("Удалить|Delete", "STO.item.delete"),
    );
  const packSize = (unit, value) => [
    field(unit, value),
    hint("До неё округляется список покупок.|The shopping list rounds up to it."),
  ];
  p("edit", stoTitle, () => edit(2, foodCategory(0), ...packSize("Обычная упаковка, мл|Usual package, ml", "1000")));
  // Amounts in two units are never added up: the journal starts anew.
  p("recount", stoTitle, () =>
    edit(
      0,
      hint("Старые записи по-новому не посчитать, поэтому история товара начнётся заново. Название, фото и место в рецептах останутся. В рецептах укажите количество снова: Омлет.|The old records cannot be counted in the new way, so the history of the product starts anew. Its name, photo and place in recipes stay. Say again how much these recipes need: Omelette."),
      field("Сколько сейчас дома, шт|How much there is now, pcs", "2"),
      foodCategory(0),
      ...packSize("Обычная упаковка, шт|Usual package, pcs", ""),
      range("1", "3", "Когда останется 1 шт, докупить до 3 шт.|With 1 pc left, buy up to 3 pcs."),
    ),
  );
  p("delete", stoTitle, () =>
    confirmAction(
      "Удалить «Молоко»?|Delete “Milk”?",
      "Исчезнут остаток, история и место в рецептах. Если товар встретится в чеке, спрошу о нём снова.|Its amount, history and place in recipes go too. I’ll ask about it again if a receipt has it.",
      "Удалить|Delete",
      "STO.stock",
      "STO.item.edit",
      "danger",
      "STO.stock",
    ),
  );
  p("leave", stoTitle, () => leaving("STO.stock", "Изменения товара не сохранены.|The changes are not saved.", "STO.item.saved", "STO.item"));
});

groupOf(27, "STO.new", "STO.overview", (p) => {
  const form = ({ name = "", error = "", how = 0, category = -1, amount, enough = "", save = true }) =>
    sheet(
      "STO.overview",
      "Новый товар|New thing",
      field("Название|Name", name, error),
      pickTitle("Как считать|How to count"),
      segments(HOW, how, "STO.new.filled", "STO.new.weight", "STO.new.filled", "STO.new.level"),
      ...amount,
      foodCategory(category),
      ...(how === 3
        ? []
        : [
            range(enough ? "2" : "", enough, enough ? "Когда останется 2 шт, докупить до 6 шт.|With 2 pcs left, buy up to 6 pcs." : RUN_OUT),
          ]),
      field("Сколько дней хранится|Keeps for, days", how === 1 ? "3" : ""),
      hint("Пусто, если не портится. В заморозке не считается.|Empty if it does not spoil. Not counted for frozen food."),
      save ? go("Сохранить|Save", "STO.new.saved") : inert("Сохранить|Save"),
      ghost("Отмена|Cancel", "STO.overview"),
    );
  const pieces = () => [field("Сколько штук|How many", "1")];
  p("", stoTitle, () => form({ amount: pieces(), save: false }));
  p("filled", stoTitle, () => form({ name: "Губки|Sponges", amount: [field("Сколько штук|How many", "5")], category: 7, enough: "6" }));
  p("weight", stoTitle, () =>
    form({
      name: "Фарш|Mince",
      how: 1,
      category: 1,
      amount: [
        pair(field("Сколько штук|How many", "2"), field("Вес одной, г|Weight of one, g", "450")),
        hint("Всего 900 г|900 g in all"),
      ],
    }),
  );
  p("level", stoTitle, () =>
    form({
      name: "Соль|Salt",
      how: 3,
      category: 4,
      amount: [
        hint("Без точного количества: есть, мало или нет. Удобно для круп, специй и бытовой химии.|No exact amount: enough, low or none. Good for cereals, spices and cleaning."),
        segments("Есть/Мало/Нет|Enough/Low/None", 0),
      ],
    }),
  );
  p("wrong", stoTitle, () =>
    form({ name: "Молоко|Milk", error: "Такое название уже есть.|There is one with this name already.", amount: pieces(), category: 0, save: false }),
  );
  p("limit", stoTitle, () =>
    sheet(
      "STO.overview",
      "Новый товар|New thing",
      bad("На складе уже 1000 товаров, больше не помещается. Удалите то, чем больше не пользуетесь.|There are 1000 things in the storage, and no more fit. Delete what you no longer use."),
      field("Название|Name", "Губки|Sponges"),
      go("Открыть закончившееся|Open what has run out", "STO.stock.gone"),
      ghost("Отмена|Cancel", "STO.overview"),
    ),
  );
  p("saved", stoTitle, () => toast("Сохранено|Saved") + journeys.find((one) => one.id === "STO.overview").render(), "", stoPage(0, 0));
  p("leave", stoTitle, () => leaving("STO.overview", "Товар ещё не сохранён.|The thing is not saved yet.", "STO.new.saved", "STO.overview"));
});

// Both numbers are the member's own; a third only stands there to start with.
groupOf(27, "STO.minimum", "STO.item", (p) => {
  const form = (least, most, about, error = "", name = "Молоко|Milk") =>
    sheet(
      "STO.stock",
      name.split("|").map((one, i) => ["Когда покупать: ", "When to buy: "][i] + one).join("|"),
      range(least, most, about, error),
      error ? inert("Сохранить|Save") : go("Сохранить|Save", "STO.item"),
      alt("Не предлагать|Do not suggest it", "STO.item"),
      ghost("Отмена|Cancel", "STO.item"),
    );
  p("", stoTitle, () => form("4", "12", "Когда останется 4 шт, докупить до 12 шт по 500 мл.|With 4 pcs left, buy up to 12 of 500 ml."));
  p("own", stoTitle, () => form("6", "", "Когда останется 6 шт по 500 мл, товар попадёт в «Купить».|With 6 of 500 ml left, it goes to the shopping list."));
  p("over", stoTitle, () => form("14", "12", "", "Минимум должен быть меньше максимума.|The minimum has to be less than the maximum."));
  p("order", stoTitle, () =>
    form("1", "3", "Когда останется 1 шт, заказать до 3 шт по 500 мл.|With 1 pc left, order up to 3 of 500 ml.", "", "Ополаскиватель для рта|Mouthwash"),
  );
});

groupOf(27, "STO.buy", "", (p) => {
  const nav = stoPage(0, 2);
  const REMOVE = "Убрать из списка|Take off the list";
  // A thing kept in the storage opens its card, words only open the form of a new one.
  const line = ([name, detail, value = "", glyph = ""], done = false) => {
    const isWords = detail.startsWith("Добавлено вручную");
    return h("storage.buy", t(name), t(detail), t(value), done, done ? "STO.buy" : "STO.buy.cart", t(REMOVE), {
      open: isWords ? "STO.buy.words" : "STO.buy.item",
      ask: isWords ? "STO.buy.removeWords" : "STO.buy.remove",
      glyph,
    });
  };
  const toShop = (count) =>
    h("storage.left_to_buy", t("Осталось купить: " + count + "|Left to buy: " + count), alt("Режим покупки|Shopping mode", "STO.shop"));
  const quick = (value = "") =>
    h(
      "storage.quick",
      field("Продукт или товар|Food or a household item", value),
      go("Добавить|Add", value ? "STO.buy.full" : "STO.buy.blank"),
    );
  const LIST = {
    eggs: ["Яйца|Eggs", "Омлет с сыром, завтра|Cheese omelette, tomorrow", "10 шт|10 pcs"],
    potatoes: ["Картофель|Potatoes", "Суп с рисом, 17 июня|Rice soup, June 17", "500 г|500 g"],
    carrots: ["Морковь|Carrots", "Суп с рисом, 17 июня|Rice soup, June 17", "200 г|200 g"],
    rice: ["Рис|Rice", "Заканчивается|Running out"],
    soap: ["Средство для посуды|Dish soap", "Заканчивается|Running out"],
    batteries: ["Батарейки|Batteries", "Добавлено вручную|Added by hand"],
    milk: ["Молоко|Milk", "Осталось 4 из 12 шт|4 of 12 pcs left", "8 шт|8 pcs", "Milk"],
    napkins: ["Салфетки|Napkins", "Добавлено вручную|Added by hand"],
    cheese: ["Сыр|Cheese", "Заканчивается|Running out"],
  };
  const lines = (done, ...keys) => keys.map((key) => line(LIST[key], done));
  p("", stoTitle, () => panel(quick()) + toShop(6) + panel(...lines(false, "eggs", "potatoes", "carrots", "batteries", "rice", "soap")), "", nav);
  // All about the thing, from the list: the photo first, then how much to buy and why.
  p("item", stoTitle, () =>
    over(
      "STO.buy",
      h(
        "sheet",
        t("Молоко|Milk"),
        [
          h("storage.left", t("2 л|2 l"), [t("Молочное и яйца|Dairy and eggs"), t("4 шт по 500 мл|4 of 500 ml")]),
          h("storage.photo", "Milk", t("Убрать фото|Remove the photo"), "STO.item.photoRemove"),
          stoRow("Cart", "Купить|To buy", "Осталось 4 из 12 шт|4 of 12 pcs left", "8 шт по 500 мл|8 of 500 ml", ""),
          segments("Пополнить/Списать/Остаток|Add/Use/Left", 1),
          field("Сколько, мл|How much, ml", "500"),
          go("Записать|Record", "STO.item.saved"),
          alt("Закончилось|Run out", "STO.item.gone"),
        ].join(""),
        t("Закрыть|Close"),
        ["Settings", t("Изменить|Edit"), "STO.item.edit"],
      ),
    ),
  );
  p("words", stoTitle, () =>
    sheet(
      "STO.buy",
      "О товаре|About it",
      hint("Уже в списке. Можно заполнить данные или просто закрыть окно.|It is on the list already. Fill in what you like, or just close the window."),
      field("Название|Name", "Батарейки|Batteries"),
      pickTitle("Как считать|How to count"),
      segments(HOW, 0, "STO.buy.words", "STO.buy.words", "STO.buy.words", "STO.buy.words"),
      field("Сколько штук|How many", "4"),
      foodCategory(),
      ghost("Добавить фото|Add a photo", "STO.buy.words"),
      go("Сохранить|Save", "STO.buy"),
      ghost("Закрыть|Close", "STO.buy"),
    ),
  );
  p("remove", stoTitle, () =>
    confirmAction(
      "Убрать «Яйца» из списка?|Remove “Eggs” from the list?",
      "На складе товар останется. В список он вернётся сам, когда снова понадобится.|It stays in the storage and comes back to the list by itself when it is needed again.",
      "Убрать|Remove",
      "STO.buy",
      "STO.buy",
      "primary",
    ),
  );
  p("removeWords", stoTitle, () =>
    confirmAction(
      "Убрать «Батарейки» из списка?|Remove “Batteries” from the list?",
      "Эта запись есть только в списке, поэтому исчезнет совсем.|This line is only in the list, so it will be gone for good.",
      "Убрать|Remove",
      "STO.buy",
      "STO.buy",
      "primary",
    ),
  );
  p("typing", stoTitle, () => panel(quick("Салфетки|Napkins")) + panel(...lines(false, "eggs", "potatoes", "carrots", "batteries", "rice", "soap")), "", nav);
  // "Add" has put it on the list; the form over it may be swiped away with nothing filled in.
  p("full", stoTitle, () =>
    sheet(
      "STO.buy",
      "О товаре|About it",
      hint("Уже в списке. Можно заполнить данные или просто закрыть окно.|It is on the list already. Fill in what you like, or just close the window."),
      field("Название|Name", "Корм для кота|Cat food"),
      pickTitle("Как считать|How to count"),
      segments(HOW, 1, "STO.buy.full", "STO.buy.full", "STO.buy.full", "STO.buy.full"),
      pair(field("Сколько штук|How many", "6"), field("Вес одной, г|Weight of one, g", "85")),
      hint("Всего 510 г|510 g in all"),
      foodCategory(),
      range("", "", RUN_OUT),
      go("Сохранить|Save", "STO.buy"),
      ghost("Закрыть|Close", "STO.buy"),
    ),
  );
  p("blank", stoTitle, () =>
    sheet(
      "STO.buy",
      "Добавить в список|Add to the list",
      field("Название|Name", ""),
      pickTitle("Как считать|How to count"),
      segments(HOW, 0, "STO.buy.blank", "STO.buy.blank", "STO.buy.blank", "STO.buy.blank"),
      pair(field("Сколько штук|How many", "1"), field("Вес одной, г|Weight of one, g", "")),
      foodCategory(),
      range("", "", RUN_OUT),
      inert("Сохранить|Save"),
      ghost("Отмена|Cancel", "STO.buy"),
    ),
  );
  p("known", stoTitle, () =>
    sheet(
      "STO.buy",
      "О товаре|About it",
      hint("Уже в списке. Можно заполнить данные или просто закрыть окно.|It is on the list already. Fill in what you like, or just close the window."),
      field("Название|Name", "Молоко|Milk"),
      hint("Уже есть на складе, осталось: 1,2 л. Скажите, сколько купить.|It is in the storage already, left: 1.2 l. Say how much to buy."),
      pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "1000")),
      hint("Всего 2 л|2 l in all"),
      go("Сохранить|Save", "STO.buy"),
      ghost("Закрыть|Close", "STO.buy"),
    ),
  );
  // The receipt comes first: it fills the storage and closes the list by itself.
  p(
    "cart",
    stoTitle,
    () =>
      panel(quick()) +
      toShop(4) +
      panel(...lines(false, "carrots", "batteries", "rice", "soap")) +
      panel(
        heading("В корзине|In the cart"),
        ...lines(true, "eggs", "potatoes", "cheese", "napkins"),
        actions(go("Добавить чек|Add a receipt", "EXP.add"), alt("Убрать на склад без чека|Put away without a receipt", "STO.buy.put")),
      ),
    "",
    stoPage(0, 2, 4),
  );
  // Without a receipt only the member knows how much was bought. The list gives the numbers to
  // start with, the rows are those of the scanner; nothing is stored before the button.
  const PUT = "Что купили|What was bought";
  const SIGNS = () => ["Меньше|Less", "Больше|More", "Не купили, вернуть в список|Not bought, back to the list"].map(t);
  const bought = (name, detail, value, state = {}) =>
    h("storage.scanned", t(name), t(detail), t(value), { next: "STO.buy.putExact", words: SIGNS(), ...state });
  // Words are no thing of the storage: crossed out, unless the member wants to keep it.
  const inWords = (kept) =>
    heading("Записано словами|Written in words") +
    (kept
      ? stoRow("PackagePlus", "Салфетки|Napkins", "Новый товар, 2 шт|A new thing, 2 pcs", "", "STO.buy.putWords")
      : stoRow("CircleSlash", "Салфетки|Napkins", "Просто вычеркну из списка|I’ll just cross it out", "", "STO.buy.putWords"));
  const putAway = (count, more, ...rows) =>
    sheet("STO.buy.cart", PUT, ...rows, more ? hint(more) : "", go("Убрать на склад: " + count + "|Put away: " + count, "STO.buy.finished"), ghost("Отмена|Cancel", "STO.buy.cart"));
  const START = "Количество взято из списка. Поправьте, если купили другое.|The amounts are those of the list. Correct them if you bought something else.";
  const eggsBought = () => bought("Яйца|Eggs", "", "10 шт|10 pcs");
  const potatoes = (done) => bought("Картофель|Potatoes", done ? "Годен до 30 июня|Good until June 30" : "", done ? "1,2 кг|1.2 kg" : "500 г|500 g");
  p("put", stoTitle, () =>
    putAway(
      2,
      "1 товар останется в корзине, пока вы не скажете, сколько купили.|1 thing stays in the cart until you say how much you bought.",
      hint(START),
      eggsBought(),
      potatoes(),
      bought("Сыр|Cheese", "В списке не было количества|The list had no amount", "", { fill: t("Сколько?|How much?") }),
      inWords(false),
    ),
  );
  p("putReady", stoTitle, () => putAway(4, "", hint(START), eggsBought(), potatoes(true), bought("Сыр|Cheese", "", "300 г|300 g"), inWords(true)));
  p("putExact", stoTitle, () =>
    sheet(
      "STO.buy.cart",
      "Картофель|Potatoes",
      pair(field("Сколько штук|How many", "1"), field("Вес одной, г|Weight of one, g", "1200")),
      field("Годен до|Good until", "30.06.2027|06/30/2027"),
      go("Сохранить|Save", "STO.buy.putReady"),
      ghost("Отмена|Cancel", "STO.buy.put"),
    ),
  );
  p("putWords", stoTitle, () =>
    sheet(
      "STO.buy.cart",
      "Салфетки|Napkins",
      choices(
        [
          ["Просто вычеркнуть|Just cross it out", "На склад не попадёт|It does not go to the storage", "STO.buy.put"],
          ["Сохранить в товарах|Keep it in the storage", "Буду следить, сколько осталось|I’ll keep count of what is left", "STO.buy.putWords"],
        ],
        1,
      ),
      pickTitle("Как считать|How to count"),
      segments(HOW, 0, "STO.buy.putWords", "STO.buy.putWords", "STO.buy.putWords", "STO.buy.putWords"),
      field("Сколько штук|How many", "2"),
      foodCategory(8),
      go("Сохранить|Save", "STO.buy.putReady"),
      ghost("Отмена|Cancel", "STO.buy.put"),
    ),
  );
  // Only words in the cart: there is nothing to store.
  p("putCrossOut", stoTitle, () =>
    sheet("STO.buy.cart", PUT, inWords(false), go("Вычеркнуть из списка|Cross out of the list", "STO.buy.finished"), ghost("Отмена|Cancel", "STO.buy.cart")),
  );
  // More than six lines go the way a shop does: shelf by shelf.
  p(
    "shelves",
    stoTitle,
    () =>
      panel(quick()) +
      toShop(8) +
      panel(heading("Молочное и яйца|Dairy and eggs"), ...lines(false, "milk", "eggs")) +
      panel(heading("Овощи и фрукты|Vegetables and fruit"), ...lines(false, "potatoes", "carrots")) +
      panel(heading("Бакалея|Groceries"), ...lines(false, "rice")) +
      panel(heading("Бытовая химия|Cleaning"), ...lines(false, "soap")) +
      panel(heading("Остальное|Everything else"), ...lines(false, "batteries", "napkins")),
    "",
    stoPage(0, 2, 8),
  );
  p(
    "finished",
    stoTitle,
    () => toast("4 покупки убраны на склад|4 purchases put away") + panel(quick()) + panel(...lines(false, "carrots", "batteries", "rice", "soap")),
    "",
    stoPage(0, 2, 4),
  );
  p(
    "empty",
    stoTitle,
    () =>
      quick() +
      outcome(
        "CircleCheck",
        "Покупать нечего|Nothing to buy",
        "",
        "Сюда сами попадают товары, которых осталось мало, и продукты для блюд из меню.|Things that are running low and food for the menu come here by themselves.",
        alt("Открыть меню|Open the menu", "STO.menu"),
      ),
    "",
    stoPage(0, 2, 0),
  );
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.buy"), "", nav);
});

// What is ordered instead of being fetched from a shop. The button of a row names its next
// stage and asks before it moves on; the row opens the order, where any stage can be chosen.
// What has come leaves for the archive.
groupOf(27, "STO.orders", "", (p) => {
  const nav = stoPage(0, 3);
  const order = (name, detail, stage, next, { open = "STO.orders.one", glyph = "" } = {}) =>
    h("storage.order", t(name), t(detail), alt(stage, next), { open, glyph });
  const WAY = "В пути|On the way";
  const PICK = "Надо забрать|To pick up";
  const GOT = "Получено|Received";
  const rinse = (stage = WAY, next = "STO.orders.toWay") =>
    order(
      "Ополаскиватель для рта|Mouthwash",
      stage === WAY ? "2 шт по 500 мл · Осталось 1 из 3 шт|2 of 500 ml · 1 of 3 pcs left" : "2 шт по 500 мл · shop.example.test|2 of 500 ml · shop.example.test",
      stage,
      next,
      { open: "STO.orders.item", glyph: "Bath" },
    );
  const mat = () => order("Коврик в ванную|Bath mat", "50 на 80, серый · home.example.test|50 by 80, grey · home.example.test", WAY, "STO.orders.toWay");
  const filters = () => order("Фильтры для воды|Water filters", "shop.example.test", PICK, "STO.orders.toReady");
  const chair = () => order("Офисный стул|Office chair", "Пункт выдачи у дома|The pick-up point near home", GOT, "STO.orders.come");
  const quick = (value = "") =>
    h("storage.quick", field("Что заказать|What to order", value), go("Добавить|Add", value ? "STO.orders.added" : "STO.orders.new"));
  const wanted = (...rows) => panel(heading("Нужно заказать|To order"), ...rows);
  const way = (...rows) => panel(heading(WAY), ...rows);
  const ready = (...rows) => panel(heading(PICK), ...rows);
  const archive = () => ghost("Архив заказов|Archive of orders", "STO.orders.archive");
  const all = () => panel(quick()) + wanted(rinse(), mat()) + way(filters()) + ready(chair()) + archive();
  const states = (on) =>
    segments("Нужно заказать/В пути|To order/On the way", on < 2 ? on : -1) + segments("Надо забрать/Получено|To pick up/Received", on - 2);
  // A chair needs no amount, so the fields open only when they are wanted.
  const howMuch = () => ghost("Указать количество, вес или объём|Say how many, a weight or a volume", "STO.orders.much");
  const form = (parent, title, name, note = "", much = howMuch()) =>
    sheet(
      parent,
      title,
      note,
      field("Что заказать|What to order", name),
      much,
      states(0),
      field("Ссылка|Link", name.startsWith("Коврик") ? "home.example.test/mat" : ""),
      field("Заметка|Note", name.startsWith("Коврик") ? "50 на 80, серый|50 by 80, grey" : ""),
      hint("Размер, цвет, номер заказа или где забрать|Size, colour, order number or where to pick it up"),
    );
  p("", stoTitle, all, "", nav);
  p("typing", stoTitle, () => panel(quick("Коврик в ванную|Bath mat")) + wanted(rinse()) + way(filters()) + ready(chair()) + archive(), "", nav);
  p("added", stoTitle, () =>
    form("STO.orders", "Заказ|Order", "Коврик в ванную|Bath mat", hint("Уже в списке. Можно заполнить данные или просто закрыть окно.|It is on the list already. Fill in what you like, or just close the window.")) +
    actions(go("Сохранить|Save", "STO.orders"), ghost("Закрыть|Close", "STO.orders")),
  );
  p("much", stoTitle, () =>
    form(
      "STO.orders",
      "Заказ|Order",
      "Шампунь|Shampoo",
      "",
      segments("Штуки/Вес/Объём|Pieces/Weight/Volume", 2) + pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "400")) + hint("Всего 800 мл|800 ml in all"),
    ) + actions(go("Сохранить|Save", "STO.orders"), ghost("Отмена|Cancel", "STO.orders"), ghost("Удалить|Delete", "STO.orders.remove")),
  );
  p("new", stoTitle, () => form("STO.orders", "Новый заказ|New order", "") + actions(inert("Сохранить|Save"), ghost("Отмена|Cancel", "STO.orders")));
  p("one", stoTitle, () => form("STO.orders", "Заказ|Order", "Коврик в ванную|Bath mat") + actions(go("Сохранить|Save", "STO.orders"), ghost("Отмена|Cancel", "STO.orders"), ghost("Удалить|Delete", "STO.orders.remove")));
  // A thing that is always ordered: how much is asked too.
  p("item", stoTitle, () =>
    sheet(
      "STO.orders",
      "Заказ|Order",
      field("Что заказать|What to order", "Ополаскиватель для рта|Mouthwash"),
      states(0),
      field("Ссылка|Link", "shop.example.test/rinse"),
      ghost("Открыть shop.example.test|Open shop.example.test", "STO.orders.item"),
      pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "500")),
      field("Заметка|Note", ""),
      actions(go("Сохранить|Save", "STO.orders"), ghost("Отмена|Cancel", "STO.orders"), ghost("Убрать|Remove", "STO.orders.remove")),
    ),
  );
  p("toWay", stoTitle, () =>
    ask(
      "STO.orders",
      "«Ополаскиватель для рта» уже в пути?|Is “Mouthwash” on the way?",
      "Перенесу в «В пути». Пока заказ не получен, предлагать это снова не буду.|It moves to “On the way”. Until it is received, I won’t offer it again.",
      go("Да, в пути|Yes, on the way", "STO.orders.ordered"),
      ghost("Отмена|Cancel", "STO.orders"),
    ),
  );
  p("ordered", stoTitle, () => panel(quick()) + wanted(mat()) + way(rinse(PICK, "STO.orders.toReady"), filters()) + ready(chair()) + archive(), "", nav);
  p("toReady", stoTitle, () =>
    ask(
      "STO.orders.ordered",
      "«Ополаскиватель для рта» уже можно забрать?|Can “Mouthwash” be picked up?",
      "Перенесу в «Надо забрать».|It moves to “To pick up”.",
      go("Да, надо забрать|Yes, to pick up", "STO.orders.ready"),
      ghost("Отмена|Cancel", "STO.orders.ordered"),
    ),
  );
  p("ready", stoTitle, () => panel(quick()) + wanted(mat()) + way(filters()) + ready(rinse(GOT, "STO.orders.rinseCome"), chair()) + archive(), "", nav);
  // The order goes to the archive either way; the thing itself is kept or not.
  const come = (parent, name, text, to) =>
    ask(
      parent,
      name,
      "Заказ уйдёт в архив. Что сделать с самой вещью?|The order goes to the archive. What about the thing itself?",
      stoRow("Package", "Сохранить в товарах|Keep among the products", text, "", to) +
        stoRow("Archive", "Не сохранять|Don’t keep", "Останется только запись в архиве.|Only the record in the archive stays.", "", "STO.orders.archive"),
      ghost("Отмена|Cancel", parent),
    );
  p("come", stoTitle, () =>
    come("STO.orders", "Получено: Офисный стул|Received: Office chair", "Появится в «Запасах». Когда закончится, снова попадёт в «Заказы».|It appears among what is at home. When it runs out, it comes to Orders again.", "STO.orders.toStock"),
  );
  p("rinseCome", stoTitle, () =>
    come("STO.orders.ready", "Получено: Ополаскиватель для рта|Received: Mouthwash", "Пополню остаток в «Запасах».|I’ll add it to what is at home.", "STO.orders.fill"),
  );
  p("toStock", stoTitle, () =>
    sheet(
      "STO.orders",
      "Сохранить в товарах|Keep among the products",
      field("Название|Name", "Фильтры для воды|Water filters"),
      pickTitle("Как считать|How to count"),
      segments(HOW, 0),
      field("Сколько штук|How many", "3"),
      foodCategory(),
      pickTitle("Где берёте|Where you get it"),
      segments("В магазине/На заказ|In a shop/By order", 1),
      hint("Когда закончится, попадёт в «Заказы».|When it runs out, it goes to Orders."),
      field("Ссылка|Link", "shop.example.test/filters"),
      go("Сохранить|Save", "STO.orders.received"),
      ghost("Отмена|Cancel", "STO.orders"),
    ),
  );
  p("fill", stoTitle, () =>
    sheet(
      "STO.orders.ready",
      "Сохранить в товарах|Keep among the products",
      field("Название|Name", "Ополаскиватель для рта|Mouthwash"),
      hint("Уже есть на складе, осталось: 500 мл. Скажите, сколько пришло.|It is in the storage already, left: 500 ml. Say how much has come."),
      pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "500")),
      go("Сохранить|Save", "STO.orders.received"),
      ghost("Отмена|Cancel", "STO.orders"),
    ),
  );
  p("received", stoTitle, () => toast("Добавлено на склад|Added to the storage") + panel(quick()) + wanted(mat()) + way(filters()) + archive(), "", nav);
  p("archive", "Архив заказов|Archive of orders", () =>
    panel(
      stoRow("Package", "Офисный стул|Office chair", "14 июня · Пункт выдачи у дома|June 14 · The pick-up point near home", "", "STO.orders.one"),
      stoRow("Package", "Ополаскиватель для рта|Mouthwash", "14 июня · shop.example.test|June 14 · shop.example.test", "", "STO.orders.one"),
    ),
  );
  p("remove", stoTitle, () =>
    confirmAction(
      "Удалить заказ «Коврик в ванную»?|Delete the order “Bath mat”?",
      "Он исчезнет у всех, кто ведёт склад вместе с вами. Товары на складе останутся.|It disappears for everybody who keeps the storage with you. Things in the storage stay.",
      "Удалить|Delete",
      "STO.orders",
      "STO.orders",
    ),
  );
  p("empty", stoTitle, () =>
    quick() +
    outcome(
      "CircleCheck",
      "Заказывать нечего|Nothing to order",
      "",
      "Сюда сами попадают товары, которые вы берёте на заказ, когда они заканчиваются. Всё остальное можно вписать самим.|Products you order come here by themselves when they run out. Anything else can be typed in.",
    ),
    "",
    nav,
  );
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.orders"), "", nav);
});

// For the shop itself: the list and nothing else. The screen stays on, a ticked row keeps
// its place, and a shelf with everything taken is folded into the cart below.
groupOf(27, "STO.shop", "", (p) => {
  const taken = (count) => {
    meter = h("storage.taken", count, 7);
    return "";
  };
  const title = "Режим покупки|Shopping mode";
  const row = (name, value, done = false, glyph = "") =>
    h("storage.shop", t(name), t(value), done, "STO.shop.ticked", glyph, "STO.shop.photo", t("Показать фото|Show the photo"));
  const dairy = (milk = false, eggs = false) =>
    panel(
      heading("Молочное и яйца|Dairy and eggs"),
      row("Молоко|Milk", "8 шт по 500 мл|8 of 500 ml", milk, "Milk"),
      row("Яйца|Eggs", "10 шт|10 pcs", eggs),
    );
  const greens = () =>
    panel(
      heading("Овощи и фрукты|Vegetables and fruit"),
      row("Картофель|Potatoes", "500 г|500 g"),
      row("Морковь|Carrots", "200 г|200 g"),
    );
  const rest = () => panel(heading("Остальное|Everything else"), row("Рис|Rice", ""), row("Батарейки|Batteries", ""), row("Средство для посуды|Dish soap", ""));
  const cart = () => panel(stoRow("Cart", "В корзине|In the cart", "", "2", "STO.shop.cart"));
  p("", title, () => taken(0) + dairy() + greens() + rest());
  p("ticked", title, () => taken(1) + dairy(true) + greens() + rest());
  p("shelf", title, () => taken(2) + greens() + rest() + cart());
  p("cart", title, () =>
    taken(2) +
    greens() +
    rest() +
    panel(
      stoRow("Cart", "В корзине|In the cart", "", "2", "STO.shop.shelf"),
      row("Молоко|Milk", "8 шт по 500 мл|8 of 500 ml", true, "Milk"),
      row("Яйца|Eggs", "10 шт|10 pcs", true),
    ),
  );
  p("photo", title, () =>
    card("STO.shop", "Молоко|Milk", note("8 шт по 500 мл|8 of 500 ml"), h("storage.photo", "Milk")),
  );
  p("offline", title, () =>
    offline("Отмечайте как обычно, отправлю, когда появится сеть.|Tick things off as usual, I’ll send it when the network is back.") +
    taken(1) +
    dairy(true) +
    greens() +
    rest(),
  );
  p("done", title, () =>
    taken(7) +
    outcome(
      "CircleCheck",
      "Всё в корзине|Everything is in the cart",
      "",
      "",
      go("Добавить чек|Add a receipt", "EXP.add"),
      alt("Убрать на склад без чека|Put away without a receipt", "STO.buy.put"),
    ),
  );
  p("empty", title, () => outcome("CircleCheck", "Покупать нечего|Nothing to buy", "", "", alt("Вернуться к списку|Back to the list", "STO.buy.empty")));
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.shop"));
});

// The last resort: a purchase without a receipt, package after package before the camera.
groupOf(27, "STO.scan", "STO.overview", (p) => {
  const title = "Сканер|Scanner";
  const AIM =
    "Наведите камеру на штрихкод, следующий товар можно сразу за ним. Картинка никуда не отправляется.|Point the camera at a bar code, then at the next thing. The picture is not sent anywhere.";
  const digits = (value = "", error = "") =>
    h(
      "storage.quick",
      field("Цифры под штрихкодом|Digits under the bar code", value, error),
      value && !error ? go("Найти|Find", "STO.scan.list") : inert("Найти|Find"),
    );
  const ways = () =>
    pair(alt("Фото штрихкода|Photo of the code", "STO.scan.noCode"), alt("Ввести цифры|Type the digits", "STO.scan.digits"));
  const camera = ({ aim = AIM, error = "", below = ways(), code = "bars" } = {}) =>
    panel(h("expense.camera", t("Картинка с камеры|What the camera sees"), code), hint(aim), error ? bad(error) : "", below);
  const WORDS = () => ["Меньше|Less", "Больше|More", "Убрать|Remove"].map(t);
  const kefir = () => h("storage.scanned", t("Кефир|Kefir"), t("2 шт по 450 мл|2 of 450 ml"), t("900 мл|900 ml"), { next: "STO.scan.exact", words: WORDS() });
  const cheese = () => h("storage.scanned", t("Сыр|Cheese"), t("Вес с этикетки|The weight of the label"), t("312 г|312 g"), { one: true, next: "STO.scan.exact", words: WORDS() });
  const bought = () =>
    h("storage.scanned", t("Молоко|Milk"), t("1 л уже добавлен по чеку, 13 июня|1 l is already added by a receipt, June 13"), t("0 мл|0 ml"), { one: true, next: "STO.scan.exact", words: WORDS() });
  const unknown = () =>
    h("storage.scanned", t("Незнакомый штрихкод|Unknown bar code"), "4870000000029", "", { fill: t("Заполнить|Fill in"), next: "STO.scan.unknown", words: WORDS() });
  const found = (rows, count, more = "") =>
    panel(heading("Отсканировано|Scanned"), ...rows, more ? hint(more) : "", count ? go("Добавить на склад: " + count + "|Add to storage: " + count, "STO.scan.added") : inert("Добавить на склад: 0|Add to storage: 0"));
  const LEFT = "1 незнакомый товар останется в списке, пока вы его не заполните.|1 unknown thing stays in the list until you fill it in.";
  p("", title, () => camera());
  p("denied", title, () =>
    panel(
      note("Камера закрыта для сайта. Разрешите её в настройках браузера или выберите фото штрихкода.|The site may not use the camera. Allow it in the browser settings or choose a photo of the bar code."),
      ways(),
    ),
  );
  p("noCamera", title, () =>
    panel(note("Камера не открылась. Выберите фото штрихкода или введите цифры под ним.|The camera did not open. Choose a photo of the bar code or type the digits under it."), ways()),
  );
  p("noCode", title, () => camera({ error: "На фото не видно кода. Снимите его ближе и ровнее или введите цифры.|No code can be seen in the photo. Take it closer and straighter or type the digits." }));
  p("digits", title, () => camera({ below: digits("4870000000012") }));
  p("misread", title, () => camera({ below: digits("4870000000019", "Это не штрихкод товара. Проверьте цифры.|This is not a bar code of goods. Check the digits.") }));
  p("list", title, () => camera() + found([kefir(), cheese()], 2));
  p("received", title, () => camera() + found([bought(), kefir()], 1));
  p("unknown", title, () => camera() + found([unknown(), kefir()], 1, LEFT));
  p("offline", title, () => offline("Отсканированное не пропадёт, добавлю, когда появится сеть|What is scanned stays, I’ll add it once you’re online") + camera({ error: "" }) + found([kefir(), cheese()], 0));
  // A receipt knows every purchase, so its code is worth more than the packages.
  p("receipt", title, () =>
    camera({ code: "qr" }) +
    h(
      "expense.ask",
      t("Это QR-код чека|This is the QR code of a receipt"),
      t("Чек добавит все покупки сразу, сканировать их не нужно.|The receipt adds every purchase at once, with no need to scan them."),
      t("Добавить чек|Add the receipt"),
      "EXP.add.reading",
      tone,
    ),
  );
  p("exact", title, () =>
    sheet(
      "STO.scan.list",
      "Кефир|Kefir",
      pair(field("Сколько штук|How many", "2"), field("Объём одной, мл|Volume of one, ml", "450")),
      hint("Всего 900 мл|900 ml in all"),
      field("Годен до|Good until", "24.06.2027|06/24/2027"),
      go("Сохранить|Save", "STO.scan.list"),
      ghost("Отмена|Cancel", "STO.scan.list"),
    ),
  );
  const fill = (known, ...content) =>
    sheet(
      "STO.scan.unknown",
      "Незнакомый штрихкод|Unknown bar code",
      hint("4870000000029"),
      choices(
        [
          ["Есть на складе|In the storage", "Прибавится к товару, который вы уже ведёте|It adds to a thing you keep already", "STO.scan.known"],
          ["Новый товар|A new thing", "Заведу его и узнаю в следующий раз|I’ll start keeping it and know it next time", "STO.scan.fill"],
        ],
        known ? 0 : 1,
      ),
      ...content,
      go("Сохранить|Save", "STO.scan.list"),
      ghost("Отмена|Cancel", "STO.scan.unknown"),
    );
  p("fill", title, () =>
    fill(
      false,
      field("Название|Name", "Творог|Cottage cheese"),
      pickTitle("Как считать|How to count"),
      segments(HOW, 1),
      field("Сколько в одной упаковке, г|How much is in one package, g", "200"),
      hint("Отсканировано 1 шт., всего 200 г|1 scanned, 200 g in all"),
      foodCategory(0),
    ),
  );
  p("known", title, () =>
    fill(
      true,
      h("expense.suggest", field("Товар|Thing", "мол|mil"), t("Молоко/Молоко кокосовое|Milk/Coconut milk").split("/")),
      field("Сколько в одной упаковке, мл|How much is in one package, ml", "1000"),
      hint("Отсканировано 1 шт., всего 1 л|1 scanned, 1 l in all"),
    ),
  );
  p("added", stoTitle, () => toast("Добавлено 2 товара|2 things added") + journeys.find((one) => one.id === "STO.overview").render(), "", stoPage(0, 0));
  p(
    "link",
    "Связать штрихкод|Link a bar code",
    () => camera({ aim: "Отсканируйте упаковку. Дальше сканер узнает по ней «Молоко».|Scan the package. The scanner will know “Milk” by it." }),
    "STO.item",
  );
});

// What a receipt has brought. An answer is remembered, so a product is asked about once.
groupOf(27, "STO.receipts", "STO.overview", (p) => {
  const title = "Чеки|Receipts";
  const ROWS = (named) => [
    named
      ? stoRow("PackagePlus", "Товар без названия|A product without a name", "Губки · 1 шт · новый товар|Sponges · 1 pc · new", "× 1", "STO.receipts.unnamed")
      : stoRow("CircleAlert", "Товар без названия|A product without a name", "Скажите, что это было|Say what it was", "× 1", "STO.receipts.unnamed"),
    stoRow("Check", "Молоко «Луговое» 1 л|Meadow milk 1 l", "Молоко · 2 л|Milk · 2 l", "× 2", "STO.receipts.known"),
    stoRow("PackagePlus", "Творог 5 % 200 г|Cottage cheese 5% 200 g", "Творог · 200 г · новый товар|Cottage cheese · 200 g · new", "× 1", "STO.receipts.new"),
    stoRow("Check", "Яблоки сезонные, кг|Seasonal apples, kg", "Яблоки · 1,2 кг|Apples · 1.2 kg", "× 1,216|× 1.216", "STO.receipts.known"),
    stoRow("CircleSlash", "Пакет-майка|Carrier bag", "Не добавлять|Do not add", "× 1", "STO.receipts.skip"),
    stoRow("Check", "Возврат: Сыр 150 г|Refund: Cheese 150 g", "Сыр · спишется 150 г|Cheese · 150 g goes out", "× 1", "STO.receipts.known"),
  ];
  const open = (named, extra = "") =>
    panel(
      heading("Зелёная лавка · сегодня|Green Shop · today"),
      hint("Проверьте, куда попадёт каждая покупка. Нажмите на строку, чтобы исправить.|Check where every purchase goes. Tap a row to correct it."),
      hint(SEEN),
      ...ROWS(named),
      extra,
      named ? "" : hint("Сначала назовите 1 товар без названия.|Name 1 product first."),
      named ? go("Всё верно|All right", "STO.receipts.saved") : inert("Всё верно|All right"),
    );
  const sorted = (name, to = "STO.receipts.reopen") =>
    panel(
      heading(name),
      stoRow("Check", "Хлеб пшеничный|Wheat bread", "На складе: Хлеб|In the storage: Bread", "× 1", to),
      stoRow("Check", "Филе куриное охл., кг|Chilled chicken fillet, kg", "На складе: Куриное филе|In the storage: Chicken fillet", "× 0,82|× 0.82", to),
      stoRow("CircleSlash", "Доставка|Delivery", "Не добавлено|Not added", "× 1", to),
    );
  const done = () =>
    panel(
      heading("Все чеки разобраны|Every receipt is sorted out"),
      hint("Новые товары появятся здесь, когда вы добавите чек в разделе «Траты».|New products appear here when you add a receipt in Expenses."),
      alt("Добавить чек|Add a receipt", "EXP.add"),
    );
  const old = () => sorted("Зелёная лавка · 12 июня|Green Shop · June 12");
  p("", title, () => open(false) + old());
  p("ready", title, () => open(true) + old());
  p("failed", title, () => open(true, bad("Не сохранилось. Проверьте подключение и нажмите ещё раз.|It was not saved. Check your connection and try again.")) + old());
  p("saved", title, () => toast("Покупки добавлены на склад|The purchases are in the storage") + done() + sorted("Зелёная лавка · сегодня|Green Shop · today") + old());
  p("done", title, () => done() + old());
  p("empty", title, () =>
    outcome(
      "Shelf",
      "Чеков пока нет|No receipts yet",
      "",
      "Добавьте чек в разделе «Траты»: покупки из него попадут сюда.|Add a receipt in Expenses: its purchases come here.",
      go("Добавить чек|Add a receipt", "EXP.add"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.receipts"));
  p("reopen", title, () =>
    ask(
      "STO.receipts.done",
      "Спросить ещё раз?|Ask again?",
      "Покупка исчезнет из остатков, а я забуду ответ и спрошу снова.|The purchase leaves the storage, and I’ll forget the answer and ask again.",
      go("Спросить ещё раз|Ask again", "STO.receipts"),
      ghost("Отмена|Cancel", "STO.receipts.done"),
    ),
  );
  // Three answers with a line about each: short labels were cut on a phone.
  const row = (name, on, ...content) =>
    sheet(
      "STO.receipts",
      name,
      choices(
        [
          ["Есть на складе|In the storage", "Прибавится к товару, который вы уже ведёте|It adds to a thing you keep already", "STO.receipts.known"],
          ["Новый товар|A new thing", "Заведу его и буду следить за остатком|I’ll start keeping count of it", "STO.receipts.new"],
          ["Не добавлять|Do not add", "Пакет, доставка или то, за чем не нужно следить|A bag, a delivery or anything not worth keeping track of", "STO.receipts.skip"],
        ],
        on,
      ),
      ...content,
      h("expense.remember", t("Запомнить|Remember"), t("В следующий раз не спрошу.|I won’t ask next time."), true, tone),
      go("Сохранить|Save", "STO.receipts.ready"),
      ghost("Отмена|Cancel", "STO.receipts"),
    );
  p("known", title, () =>
    row(
      "Молоко «Луговое» 1 л|Meadow milk 1 l",
      0,
      h("expense.suggest", field("Товар|Thing", "Молоко|Milk"), []),
      field("Сколько в одной штуке из чека, мл|How much is one of the receipt, ml", "1000"),
      hint("В чеке 2 шт., всего 2 л|The receipt has 2, 2 l in all"),
    ),
  );
  p("typing", title, () =>
    row(
      "Молоко «Луговое» 1 л|Meadow milk 1 l",
      0,
      h("expense.suggest", field("Товар|Thing", "мол|mil"), t("Молоко/Молоко кокосовое|Milk/Coconut milk").split("/")),
    ),
  );
  const fresh = (name) => [
    field("Название|Name", name),
    pickTitle("Как считать|How to count"),
  ];
  p("new", title, () =>
    row(
      "Творог 5 % 200 г|Cottage cheese 5% 200 g",
      1,
      ...fresh("Творог|Cottage cheese"),
      segments(HOW, 1),
      field("Сколько в одной штуке из чека, г|How much is one of the receipt, g", "200"),
      hint("В чеке 1 шт., всего 200 г|The receipt has 1, 200 g in all"),
      foodCategory(0),
    ),
  );
  p("unnamed", title, () =>
    row(
      "Товар без названия|A product without a name",
      1,
      hint("В чеке только код. Скажите, что это было.|The receipt has only a code. Say what it was."),
      ...fresh("Губки|Sponges"),
      segments(HOW, 0),
      field("Сколько в одной штуке из чека, шт|How many are one of the receipt", "1"),
      foodCategory(7),
    ),
  );
  p("skip", title, () => row("Пакет-майка|Carrier bag", 2));
  p("leave", title, () => leaving("STO.receipts", "Ответ не сохранён.|The answer is not saved.", "STO.receipts.ready", "STO.receipts"));
});
