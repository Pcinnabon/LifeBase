// Expenses, the second part: everything around the statement. Lists, receipts, what is
// written by hand, and the settings. Today is June 14, 2027.
const CATS = "Продукты/Кафе/Топливо/Дом/Здоровье/Подарки/Развлечения/Другое|Groceries/Cafes/Fuel/Home/Health/Gifts/Entertainment/Other";
const category = (on = 0) => pickTitle("Категория|Category") + choice(CATS, on);
const search = (label, value = "") => h("expense.search", t(label), t(value));
// Nothing found is a page of one colour, like every empty one: the search stays to correct it.
const nothing = (label, value, detail, ...buttons) =>
  search(label, value) + outcome("Inbox", "Ничего не нашлось|Nothing was found", "", detail, ...buttons);
const PERIODS = "Месяц/Квартал/Год/Всё|Month/Quarter/Year/All";
const saveBar = (to, back) => [go("Сохранить|Save", to), ghost("Отмена|Cancel", back)];

groupOf(26, "EXP.list", "", (p) => {
  const title = "Траты|Expenses",
    nav = mainPage(1);
  const top = ({ found = "", kind = 0 } = {}) =>
    panel(
      search("Найти операцию или товар|Find a transaction or a product", found),
      found
        ? note("Поиск по всем месяцам|All months are searched")
        : j("period", t("Июнь 2027|June 2027"), t("Предыдущий месяц|Previous month"), t("Следующий месяц|Next month")),
      choice("Все/Траты/Доходы/Переводы|All/Spending/Income/Transfers", kind),
      field("Категория|Category", "Все категории|All categories"),
    );
  const days = () =>
    panel(
      heading("14 июня, понедельник|Monday, June 14"),
      operation("Cart", "Зелёная лавка|Green Shop", "Продукты · 9 товаров|Groceries · 9 items", "−4 260 ₸|−₸4,260", "EXP.item.receipt"),
      operation("Coffee", "Кофейня «Утро»|Morning Cafe", "Кафе и рестораны|Cafes and restaurants", "−1 890 ₸|−₸1,890"),
    ) +
    panel(
      heading("13 июня, воскресенье|Sunday, June 13"),
      operation("Fuel", "АЗС «Север»|North Fuel", "Топливо · в обработке|Fuel · pending", "−15 000 ₸|−₸15,000"),
      operation("Swap", "Лена К.|Lena K.", "Перевод · Нужен ответ|Transfer · Needs an answer", "−10 000 ₸|−₸10,000", "EXP.item.transfer"),
      operation("Gift", "Цветы|Flowers", "Подарки · наличные|Gifts · cash", "−6 000 ₸|−₸6,000", "EXP.item.manual"),
      operation("Plus", "Марат С.|Marat S.", "Доход|Income", "+40 000 ₸|+₸40,000"),
    ) +
    alt("Показать ещё|Show more", "EXP.list");
  p("", title, () => top() + days(), "", nav);
  p(
    "found",
    title,
    () =>
      top({ found: "кофе|coffee" }) +
      panel(
        heading("14 июня, понедельник|Monday, June 14"),
        operation("Coffee", "Кофейня «Утро»|Morning Cafe", "Кафе и рестораны|Cafes and restaurants", "−1 890 ₸|−₸1,890"),
      ) +
      panel(
        heading("28 мая, пятница|Friday, May 28"),
        operation("Cart", "Зелёная лавка|Green Shop", "В чеке: Кофе молотый 250 г|On the receipt: Ground coffee 250 g", "−7 340 ₸|−₸7,340", "EXP.item.receipt"),
      ),
    "",
    nav,
  );
  p("nothing", title, () =>
    nothing(
      "Найти операцию или товар|Find a transaction or a product",
      "велосипед|bicycle",
      "Искали по всем месяцам. Измените запрос или сбросьте условия.|All months were searched. Change your search or clear the filters.",
      go("Сбросить|Clear", "EXP.list"),
    ), "", nav);
  p("empty", title, () => emptyMonth(), "", nav);
  p("loading", title, () => top() + j("loading"), "", nav);
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.list"), "", nav);
});

// One transaction opens in a sheet over the list. The bank's day and sum are not changed.
groupOf(26, "EXP.item", "", (p) => {
  const title = "Траты|Expenses";
  const nav = mainPage(1);
  const form = (sum, about, ...content) => sheet("EXP.list", sum, note(about), ...content);
  const item = (id, render) => p(id, title, render, "", nav);
  item("", () =>
    form(
      "−1 890 ₸|−₸1,890",
      "Сегодня · " + CARD + "|Today · " + CARD,
      field("Название|Name", "Кофейня «Утро»|Morning Cafe"),
      choice("Трата/Перевод|Expense/Transfer", 0),
      category(1),
      field("Заметка|Note"),
      h("expense.remember", t("Запомнить|Remember"), t("Так же отмечать все покупки здесь.|Mark every purchase here the same way."), false),
      alt("Все покупки в этом магазине|All purchases at this shop", "EXP.shop"),
      ...saveBar("EXP.item.saved", "EXP.list"),
    ),
  );
  item("receipt", () =>
    form(
      "−4 260 ₸|−₸4,260",
      "Сегодня, 18:42 · " + CARD + "|Today, 18:42 · " + CARD,
      field("Название|Name", "Зелёная лавка|Green Shop"),
      category(0),
      heading("Чек|Receipt"),
      row("Молоко 1 л · 2 × 520 ₸|Milk 1 l · 2 × ₸520", "1 040 ₸|₸1,040"),
      row("Хлеб ржаной|Rye bread", "380 ₸|₸380"),
      row("Кофе молотый 250 г|Ground coffee 250 g", "2 840 ₸|₸2,840"),
      ghost("Показать все 9|Show all 9"),
      ...saveBar("EXP.item.saved", "EXP.list").slice(0, 1),
      del("Убрать чек|Remove the receipt", "EXP.item.receiptDelete"),
      ghost("Отмена|Cancel", "EXP.list"),
    ),
  );
  // A receipt came before the statement: the same sheet says so.
  item("alone", () =>
    form(
      "−2 990 ₸|−₸2,990",
      "30 апреля, 12:05|April 30, 12:05",
      note("Такой покупки в выписках пока нет. Когда загрузите выписку, соединю их, чтобы не посчитать дважды.|No statement has this purchase yet. Once you upload one, I’ll join the two and count it once."),
      field("Название|Name", "Лавка на углу|Corner Store"),
      category(0),
      heading("Чек|Receipt"),
      row("Кофе молотый 250 г|Ground coffee 250 g", "2 990 ₸|₸2,990"),
      ...saveBar("EXP.item.saved", "EXP.list").slice(0, 1),
      del("Удалить|Delete", "EXP.item.receiptDelete"),
      ghost("Отмена|Cancel", "EXP.list"),
    ),
  );
  item("transfer", () =>
    form(
      "−10 000 ₸|−₸10,000",
      "Вчера · " + CARD + "|Yesterday · " + CARD,
      note("В выписке: PEREVOD LENA K.|On the statement: PEREVOD LENA K."),
      field("Название|Name", "Лена К.|Lena K."),
      pickTitle("Считать тратой?|Count it as spending?"),
      choices([
        ["Да, это трата|Yes, it is spending", "", "EXP.item.transfer"],
        ["Нет, не считать|No, do not count it", "Свой счёт, в долг, вернули долг|Your own account, a loan, a loan paid back", "EXP.item.transfer"],
      ]),
      field("Заметка|Note"),
      inert("Сохранить|Save"),
      ghost("Отмена|Cancel", "EXP.list"),
    ),
  );
  item("manual", () =>
    form(
      "−6 000 ₸|−₸6,000",
      "Записано вручную, наличные|Written by hand, cash",
      field("На что|What for", "Цветы|Flowers"),
      field("Где|Where"),
      field("Сумма|Sum", "6000"),
      field("Дата|Date", "13.06.2027|06/13/2027"),
      category(5),
      field("Заметка|Note", "Маме на день рождения|For Mom’s birthday"),
      go("Сохранить|Save", "EXP.item.saved"),
      del("Удалить|Delete", "EXP.item.delete"),
      ghost("Отмена|Cancel", "EXP.list"),
    ),
  );
  item("leave", () =>
    leaving("EXP.list", "Изменения ещё не сохранены.|The changes are not saved yet.", "EXP.item.saved", "EXP.list"),
  );
  item("delete", () =>
    confirmAction(
      "Удалить операцию?|Delete the transaction?",
      "Цветы, 6 000 ₸, 13 июня.|Flowers, ₸6,000, June 13.",
      "Удалить|Delete",
      "EXP.list",
      "EXP.list",
    ),
  );
  item("receiptDelete", () =>
    confirmAction(
      "Убрать чек?|Remove the receipt?",
      "Покупка из выписки останется, товары из неё пропадут.|The purchase of the statement stays, its products go.",
      "Убрать чек|Remove the receipt",
      "EXP.list",
      "EXP.list",
    ),
  );
  item("saved", () => DS.toast(t("Сохранено|Saved"), { tone: "expenses" }) + journeys.find((s) => s.id === "EXP.list").render());
});

groupOf(26, "EXP.shops", "", (p) => {
  const title = "Траты|Expenses",
    nav = mainPage(2);
  const top = (found = "") => panel(choice(PERIODS, 0), search("Найти магазин|Find a shop", found));
  p(
    "",
    title,
    () =>
      top() +
      panel(
        ...[
          ["Cart", "Зелёная лавка|Green Shop", "11 покупок · в среднем 5 120 ₸|11 purchases · ₸5,120 on average", "56 320 ₸|₸56,320"],
          ["Fuel", "АЗС «Север»|North Fuel", "3 покупки · в среднем 11 500 ₸|3 purchases · ₸11,500 on average", "34 500 ₸|₸34,500"],
          ["Coffee", "Кофейня «Утро»|Morning Cafe", "9 покупок · в среднем 2 100 ₸|9 purchases · ₸2,100 on average", "18 900 ₸|₸18,900"],
          ["Heart", "Аптека «Мята»|Mint Pharmacy", "1 покупка|1 purchase", "3 450 ₸|₸3,450"],
        ].map(([glyph, name, detail, value]) => operation(glyph, name, detail, value, "EXP.shop")),
        alt("Показать ещё|Show more", "EXP.shops"),
      ),
    "",
    nav,
  );
  p("nothing", title, () =>
    nothing(
      "Найти магазин|Find a shop",
      "книжный|bookshop",
      "За этот месяц такого магазина нет.|There is no such shop in this month.",
      go("Искать за всё время|Search all time", "EXP.shops"),
      ghost("Очистить поиск|Clear the search", "EXP.shops"),
    ), "", nav);
  p(
    "empty",
    title,
    () =>
      outcome(
        "Receipt",
        "Здесь будут магазины|Shops will be here",
        "",
        "Загрузите выписку, и станет видно, где и сколько вы тратите.|Upload a statement to see where and how much you spend.",
        go("Загрузить выписку|Upload a statement", "EXP.upload"),
      ),
    "",
    nav,
  );
  p("loading", title, () => top() + j("loading"), "", nav);
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.shops"), "", nav);
});
groupOf(26, "EXP.shop", "EXP.shops", (p) => {
  const page = (products) =>
    panel(
      products
        ? summary("312 400 ₸|₸312,400", "С 9 января 2027|Since January 9, 2027", "61 покупка · Продукты|61 purchases · Groceries")
        : summary("172 500 ₸|₸172,500", "С 14 января 2027|Since January 14, 2027", "15 покупок · Топливо|15 purchases · Fuel"),
      row("Средняя покупка|Average purchase", products ? "5 120 ₸|₸5,120" : "11 500 ₸|₸11,500"),
      row("Последняя покупка|Last purchase", products ? "Сегодня|Today" : "Вчера|Yesterday"),
      products ? row("Адрес из чека|Address on the receipt", "ул. Садовая, 5|5 Garden St") : "",
    ) +
    j(
      "split",
      panel(
        heading("По месяцам|By month"),
        j(
          "bars",
          products ? [38, 61, 49, 57, 51, 56.3] : [23, 30, 27, 23, 35, 34.5],
          t("Янв/Июн|Jan/Jun").split("/"),
          t(products ? "До 61 000 ₸|Up to ₸61,000" : "До 35 000 ₸|Up to ₸35,000"), t("Траты по месяцам|Spending by month")),
      ) +
        panel(
          heading("Что здесь покупали|What was bought here"),
          products
            ? [
                ["Кофе молотый 250 г|Ground coffee 250 g", "6 покупок · всего 7|6 purchases · 7 in all", "19 880 ₸|₸19,880"],
                ["Молоко 1 л|Milk 1 l", "14 покупок · всего 22|14 purchases · 22 in all", "11 440 ₸|₸11,440"],
                ["Хлеб ржаной|Rye bread", "12 покупок · всего 12|12 purchases · 12 in all", "4 560 ₸|₸4,560"],
              ]
                .map(([name, detail, value]) => operation("Package", name, detail, value, "EXP.good"))
                .join("")
            : note("Товары видны только по чекам. Добавьте чек из этого магазина, и они появятся здесь.|Products come only from receipts. Add a receipt of this shop, and they appear here.") +
                alt("Добавить чек|Add a receipt", "EXP.add"),
        ),
      panel(
        heading("Покупки|Purchases"),
        ...(products
          ? [
              ["Сегодня|Today", "9 товаров|9 items", "−4 260 ₸|−₸4,260"],
              ["9 июня|June 9", "", "−3 780 ₸|−₸3,780"],
              ["5 июня|June 5", "4 товара|4 items", "−2 910 ₸|−₸2,910"],
              ["28 мая|May 28", "11 товаров|11 items", "−7 340 ₸|−₸7,340"],
            ]
          : [
              ["Вчера|Yesterday", "", "−15 000 ₸|−₸15,000"],
              ["8 июня|June 8", "", "−12 000 ₸|−₸12,000"],
              ["2 июня|June 2", "", "−7 500 ₸|−₸7,500"],
            ]
        ).map((args) => move(...args)),
        alt("Показать ещё|Show more", "EXP.shop"),
      ),
    );
  p("", "Зелёная лавка|Green Shop", () => page(true));
  p("bare", "АЗС «Север»|North Fuel", () => page(false));
});

groupOf(26, "EXP.goods", "", (p) => {
  const title = "Траты|Expenses",
    nav = mainPage(3);
  const top = (found = "") => panel(choice(PERIODS, 0), search("Найти товар|Find a product", found));
  p(
    "",
    title,
    () =>
      top() +
      panel(
        ...[
          ["Cart", "Кофе молотый 250 г|Ground coffee 250 g", "Продукты · 1 покупка|Groceries · 1 purchase", "2 840 ₸|₸2,840"],
          ["Cart", "Молоко 1 л|Milk 1 l", "Продукты · 5 покупок|Groceries · 5 purchases", "4 160 ₸|₸4,160"],
          ["Gift", "Цветы|Flowers", "Подарки · 1 покупка|Gifts · 1 purchase", "6 000 ₸|₸6,000"],
          ["Package", "Товар без названия|A product without a name", "Продукты · 1 покупка|Groceries · 1 purchase", "990 ₸|₸990"],
        ].map(([glyph, name, detail, value]) => operation(glyph, name, detail, value, "EXP.good")),
        alt("Показать ещё|Show more", "EXP.goods"),
      ),
    "",
    nav,
  );
  p("nothing", title, () =>
    nothing(
      "Найти товар|Find a product",
      "чай|tea",
      "За этот месяц такого товара нет.|There is no such product in this month.",
      go("Искать за всё время|Search all time", "EXP.goods"),
      ghost("Очистить поиск|Clear the search", "EXP.goods"),
    ), "", nav);
  p(
    "empty",
    title,
    () =>
      outcome(
        "Receipt",
        "Здесь будут товары|Products will be here",
        "",
        "Добавьте чек по QR-коду или запишите трату вручную, и станет видно, сколько уходит на каждый товар.|Add a receipt by its QR code or write an expense down to see how much every product costs you.",
        go("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
      ),
    "",
    nav,
  );
  p("loading", title, () => top() + j("loading"), "", nav);
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.goods"), "", nav);
});
groupOf(26, "EXP.good", "EXP.goods", (p) => {
  const title = "Кофе молотый 250 г|Ground coffee 250 g";
  const page = () =>
    panel(
      summary("19 880 ₸|₸19,880", "С 12 января 2027|Since January 12, 2027", "6 покупок · всего 7|6 purchases · 7 in all"),
      row("Последняя цена|Last price", "2 840 ₸|₸2,840"),
      row("Мин. / макс.|Low / high", "2 690 / 2 990 ₸|₸2,690 / 2,990"),
    ) +
    j(
      "split",
      panel(
        heading("Покупки|Purchases"),
        move("Сегодня|Today", "Зелёная лавка|Green Shop", "2 840 ₸|₸2,840"),
        move("28 мая|May 28", "Зелёная лавка · 2 × 2 840 ₸|Green Shop · 2 × ₸2,840", "5 680 ₸|₸5,680"),
        move("30 апреля|April 30", "Лавка на углу|Corner Store", "2 990 ₸|₸2,990"),
      ),
      panel(
        heading("О товаре|About the product"),
        field("Название товара|Name of the product", title),
        pickTitle("Категория|Category"),
        choice("Как у покупки/Продукты/Кафе/Дом/Другое|As the purchase/Groceries/Cafes/Home/Other", 0),
        actions(inert("Сохранить|Save"), alt("Объединить с другим|Merge with another", "EXP.good.merge")),
      ),
    );
  p("", title, page);
  p("merge", title, () =>
    sheet(
      "EXP.good",
      "Какой товар тот же самый?|Which product is the same?",
      note("Его покупки перейдут сюда, а в новых чеках я узнаю товар под обоими названиями.|Its purchases move here, and I’ll know it by both names on new receipts."),
      search("Найти товар|Find a product", "кофе|coffee"),
      choices(
        [
          ["КОФЕ МОЛ. 250Г|COFFEE GRND 250G", "Лавка на углу · 2 990 ₸|Corner Store · ₸2,990"],
          ["Кофе в зёрнах 1 кг|Coffee beans 1 kg", "Зелёная лавка · 9 900 ₸|Green Shop · ₸9,900"],
        ],
        0,
      ),
      go("Объединить|Merge", "EXP.good.merged"),
      ghost("Отмена|Cancel", "EXP.good"),
    ),
  );
  p("merged", title, () => DS.toast(t("Товары объединены|Products merged"), { tone: "expenses" }) + page());
});

// What no statement has: a receipt with its products, or an expense by hand, on two tabs.
groupOf(26, "EXP.add", "EXP.overview", (p) => {
  const title = "Чек или трата|Receipt or expense";
  const nav = (on) => ({
    on,
    tabs: [
      ["Чек|Receipt", "EXP.add"],
      ["Трата|Expense", "EXP.add.manual"],
    ],
  });
  const suggest = (name, value, names = [], hint = "") =>
    h("expense.suggest", field(name, value), names.map(t), t(hint));
  // Only the ways are here. What comes of a receipt is a message or a window.
  const ways = () =>
    panel(
      heading("Как добавить чек|How to add a receipt"),
      task("Сканировать QR-код|Scan the QR code", "Наведите камеру на код на чеке.|Point the camera at the code on the receipt.", "EXP.add.scan", "ScanQr"),
      task("Фото QR-кода|Photo of the QR code", "Выберите снимок, на котором виден код.|Choose a picture that shows the code.", "EXP.add.reading", "ImageUp"),
      task("По ссылке|By a link", "Вставьте адрес, который открывает QR-код.|Paste the address the QR code opens.", "EXP.add.link", "Link"),
      task("Через нейросеть|With an assistant", "Чек любого магазина, даже без QR-кода. Можно сразу несколько.|A receipt of any shop, even without a QR code. Several at once will do.", "EXP.ai", "Spark"),
    );
  const manual = ({ filled = false, typing = false, fresh = false, income = false, wrong = false } = {}) =>
    panel(
      choice("Трата/Доход|Expense/Income", income ? 1 : 0),
      suggest(income ? "За что|What for" : "На что|What for", filled || fresh ? "Цветы|Flowers" : ""),
      wrong ? h("text.error", t("Напишите, на что или где.|Say what for or where.")) : "",
      typing
        ? suggest("Где|Where", "зе|gr", ["Зелёная лавка|Green Shop", "Зерно и мельница|Grain and Mill"])
        : suggest(
            income ? "От кого|From whom" : "Где|Where",
            fresh ? "Цветочный у дома|Flowers by the house" : "",
            [],
            fresh ? "Новое: появится в подсказках.|New: it will be among the suggestions." : "Можно не заполнять.|Can be left empty.",
          ),
      field("Сумма|Sum", filled || fresh ? "6000" : "", wrong ? "Введите сумму, например 1250 или 1250,50.|Enter a sum, such as 1250 or 1250.50." : ""),
      field("Дата|Date", "14.06.2027|06/14/2027"),
      income ? "" : category(filled || fresh ? 5 : -1),
      field("Заметка|Note"),
      actions(go("Сохранить|Save", wrong || !(filled || fresh || income || typing) ? "EXP.add.wrong" : "EXP.add.saved")),
    );
  const receipt = (id, render) => p(id, title, render, undefined, nav(0));
  const byHand = (id, state) => p(id, title, () => manual(state), undefined, nav(1));
  receipt("", ways);
  // The camera reads by itself: there is no photo to take and no button to press.
  receipt("scan", () =>
    sheet(
      "EXP.add",
      "Сканировать QR-код|Scan the QR code",
      note("Наведите камеру на код, снимать не нужно. Картинка никуда не отправляется.|Point the camera at the code, no need to take a photo. The picture is not sent anywhere."),
      h("expense.camera", t("Картинка с камеры|What the camera sees")),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  receipt("denied", () =>
    sheet(
      "EXP.add",
      "Сканировать QR-код|Scan the QR code",
      note("Браузер не пускает сайт к камере. Разрешите её в настройках сайта или выберите фото.|The browser keeps the camera from the website. Allow it in the website’s settings or choose a photo."),
      go("Фото QR-кода|Photo of the QR code", "EXP.add.reading"),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  receipt("link", () =>
    sheet(
      "EXP.add",
      "По ссылке|By a link",
      note("Откройте QR-код чека телефоном и скопируйте адрес страницы. Пока читаю чеки оператора WOFD (cabinet.wofd.kz).|Open the QR code of the receipt with a phone and copy the address of the page. For now, I read receipts of the operator WOFD (cabinet.wofd.kz)."),
      field("Ссылка на чек|Link to the receipt", "https://cabinet.wofd.kz/consumer?i=1"),
      go("Добавить по ссылке|Add by the link", "EXP.add.reading"),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  receipt("reading", () =>
    sheet("EXP.add", "Читаю чек…|Reading the receipt…", note("Обычно это несколько секунд.|It usually takes a few seconds."), j("loading")),
  );
  // Every window about a trouble: what happened, what to do next, and a way out.
  receipt("noCode", () =>
    sheet(
      "EXP.add",
      "QR-код не нашёлся|No QR code found",
      note("Снимите его ближе, целиком и без бликов.|Take the whole code, closer and without glare."),
      go("Выбрать другое фото|Choose another photo", "EXP.add.reading"),
      alt("Сканировать QR-код|Scan the QR code", "EXP.add.scan"),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  receipt("foreign", () =>
    sheet(
      "EXP.add",
      "Этот чек я пока не читаю|I can’t read this receipt yet",
      note("Умею читать чеки оператора WOFD (cabinet.wofd.kz). Остальные прочитает нейросеть по фото чека.|I read receipts of the operator WOFD (cabinet.wofd.kz). An assistant reads the others from a photo."),
      go("Добавить через нейросеть|Add with an assistant", "EXP.ai"),
      alt("Исправить ссылку|Correct the link", "EXP.add.link"),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  receipt("missing", () =>
    sheet(
      "EXP.add",
      "Чек не добавлен|The receipt is not added",
      note("Оператор не нашёл такой чек. Свежий чек может появиться чуть позже.|The operator has no such receipt. A new one can take a while to appear."),
      go("Повторить|Try again", "EXP.add.reading"),
      alt("Добавить через нейросеть|Add with an assistant", "EXP.ai"),
      ghost("Отмена|Cancel", "EXP.add"),
    ),
  );
  // It is in: a message is enough, the next receipt can follow at once.
  receipt("added", () =>
    DS.toast(t("Чек добавлен: Зелёная лавка, 4 260 ₸|Receipt added: Green Shop, ₸4,260"), {
      tone: "expenses",
      action: t("Посмотреть|See it"),
      to: "EXP.item.receipt",
    }) + ways(),
  );
  byHand("manual", {});
  byHand("typing", { filled: true, typing: true });
  byHand("fresh", { fresh: true });
  byHand("income", { income: true });
  byHand("wrong", { wrong: true });
  p(
    "saved",
    "Траты|Expenses",
    () => DS.toast(t("Записано: Цветы, 6 000 ₸|Written down: Flowers, ₸6,000"), { tone: "expenses" }) + journeys.find((s) => s.id === "EXP.overview").render(),
    "",
    mainPage(0),
  );
});
groupOf(26, "EXP.ai", "EXP.add", (p) => {
  const title = "Чеки через нейросеть|Receipts with an assistant";
  const page = (state) =>
    assistant(
      "EXP.ai",
      {
        request: "В нём правила и названия ваших категорий.|It holds the rules and the names of your categories.",
        sendTitle: "Отправьте его нейросети вместе с чеками|Send it to an assistant with the receipts",
        send: "Подойдёт любая, которая понимает фото. Можно отправить фото, снимки экрана или PDF, сразу до 100 чеков.|Any assistant that understands photos will do. Send photos, screenshots or PDF, up to 100 receipts at once.",
        upload: "Перед сохранением всё можно проверить и поправить.|You can check and correct everything before it is saved.",
      },
      state,
    );
  p("", title, () => page());
  p("copied", title, () => page({ copied: true }));
  p("paste", title, () => pasteAnswer("EXP.ai", "receipts"));
  p("checking", title, () => page({ copied: true, checking: true }));
  p("wrong", title, () =>
    page({ copied: true, failed: "Ответ обрывается на чеке «Зелёная лавка». Отправьте замечания нейросети, и она пришлёт его целиком.|The answer breaks off at the receipt of Green Shop. Send the notes to the assistant, and it will send all of it." }),
  );
  const read = (...args) => h("expense.read", ...args.map((x) => (typeof x === "string" ? t(x) : x)), "EXP.ai.one");
  const found = (fixed) =>
    panel(
      summary("4 чека|4 receipts", "Найдено в ответе|Found in the answer", "Снимите отметку с тех, что не нужны. Нажмите на чек, чтобы поправить.|Untick the ones you don’t need. Open a receipt to correct it."),
      read("Зелёная лавка|Green Shop", "12 июня · Продукты · 9 товаров|June 12 · Groceries · 9 items", "−4 260 ₸|−₸4,260", true, "", ""),
      read("Аптека «Мята»|Mint Pharmacy", "11 июня · Здоровье · 2 товара|June 11 · Health · 2 items", "−3 450 ₸|−₸3,450", true, "", "Товары в сумме дают 3 150 ₸. Сверьте с чеком.|The items add up to ₸3,150. Check the receipt."),
      fixed
        ? read("Лавка на углу|Corner Store", "10 июня · Без категории · 1 товар|June 10 · No category · 1 item", "−2 990 ₸|−₸2,990", true, "", "")
        : read("Магазин не прочитан|The shop was not read", "10 июня · Без категории · 1 товар|June 10 · No category · 1 item", "−2 990 ₸|−₸2,990", true, "Укажите магазин.|Name the shop.", ""),
      read("Кофейня «Утро»|Morning Cafe", "9 июня · Кафе и рестораны|June 9 · Cafes and restaurants", "−1 890 ₸|−₸1,890", false, "", "Похоже, этот чек уже добавлен.|This receipt seems to be here already."),
      fixed ? "" : h("text.error", t("Исправьте чеки с красной надписью или снимите с них отметку.|Correct the receipts with a red note or untick them.")),
      actions(
        fixed ? go("Добавить 3 чека|Add 3 receipts", "EXP.ai.added") : inert("Добавить 3 чека|Add 3 receipts"),
        ghost("Загрузить другой ответ|Load another answer", "EXP.ai.copied"),
      ),
    );
  p("found", title, () => found(false));
  p("fixed", title, () => found(true));
  p("one", title, () =>
    sheet(
      "EXP.ai.found",
      "Чек|Receipt",
      note("10 июня, ул. Садовая, 7|June 10, 7 Garden St"),
      field("Магазин|Shop", "", "Введите название.|Enter a name."),
      field("Сумма|Sum", "2990"),
      field("Дата|Date", "10.06.2027|06/10/2027"),
      pickTitle("Категория|Category"),
      choice("Решу потом/Продукты/Кафе/Дом/Здоровье/Другое|Decide later/Groceries/Cafes/Home/Health/Other", 0),
      row("Кофе молотый 250 г|Ground coffee 250 g", "2 990 ₸|₸2,990"),
      ...saveBar("EXP.ai.fixed", "EXP.ai.found"),
    ),
  );
  p("leave", title, () =>
    leaving("EXP.ai.fixed", "Чеки ещё не добавлены.|The receipts are not added yet.", "EXP.ai.added", "EXP.overview"),
  );
  p("added", title, () =>
    outcome(
      "Statement",
      "Чеки загружены|Receipts uploaded",
      "",
      "Добавлено 3 чека, 2 из них привязаны к покупкам из выписки. Про один магазин ещё спрошу.|3 receipts added, 2 of them are attached to purchases of the statement. I’ll ask about one shop.",
      go("Ответить на 1 вопрос|Answer 1 question", "EXP.sort"),
      alt("Позже, к обзору|Later, to the overview", "EXP.overview.questions"),
      ghost("Загрузить ещё чеки|Upload more receipts", "EXP.ai"),
    ),
  );
});

groupOf(26, "EXP.settings", "EXP.overview", (p) =>
  p("", "Настройка трат|Expenses settings", () =>
    panel(
      operation("Shapes", "Категории и лимиты|Categories and limits", "Названия, значки и сколько тратить в месяц|Names, icons and how much to spend a month", "", "EXP.categories"),
      operation("Book", "Ваши ответы|Your answers", "Как раскладывать покупки и переводы|How to sort purchases and transfers", "", "EXP.rules"),
      operation("Bell", "Напоминания|Reminders", "О новых чеках и о загрузке выписки|About new receipts and the statement", "", "EXP.reminders"),
      operation("FileUp", "Выписки и банки|Statements and banks", "Что загружено, отмена, шаблоны банков|What is uploaded, undo, bank templates", "", "EXP.upload"),
    ),
  ),
);
groupOf(26, "EXP.categories", "EXP.settings", (p) => {
  const title = "Категории и лимиты|Categories and limits";
  const list = () =>
    panel(
      ...[
        ["Cart", "Продукты|Groceries", "до 120 000 ₸|up to ₸120,000"],
        ["Coffee", "Кафе и рестораны|Cafes and restaurants", "до 50 000 ₸|up to ₸50,000"],
        ["Fuel", "Топливо|Fuel", "до 40 000 ₸|up to ₸40,000"],
        ["House", "Дом|Home", ""],
        ["Heart", "Здоровье|Health", ""],
        ["Gift", "Подарки|Gifts", ""],
      ].map(([glyph, name, limit]) => operation(glyph, name, limit && "Лимит в месяц|Limit a month", limit, "EXP.categories.edit")),
      actions(go("Новая категория|New category", "EXP.categories.new")),
    );
  const icons = (on) =>
    pickTitle("Значок|Icon") +
    h("expense.icons", ["Cart", "Coffee", "Fuel", "House", "Heart", "Gift", "Dumbbell", "Clapperboard", "Smartphone", "Repeat", "Tag", "Package"], on);
  p("", title, list);
  p("edit", title, () =>
    sheet(
      "EXP.categories",
      "Категория|Category",
      field("Название|Name", "Кафе и рестораны|Cafes and restaurants"),
      field("Лимит в месяц|Limit a month", "50000"),
      note("Можно оставить пустым.|Can be left empty."),
      icons(1),
      go("Сохранить|Save", "EXP.categories"),
      del("Удалить|Delete", "EXP.categories.delete"),
      ghost("Отмена|Cancel", "EXP.categories"),
    ),
  );
  p("new", title, () =>
    sheet(
      "EXP.categories",
      "Новая категория|New category",
      field("Название|Name", "Хобби|Hobbies"),
      field("Лимит в месяц|Limit a month"),
      note("Можно оставить пустым.|Can be left empty."),
      icons(10),
      ...saveBar("EXP.categories", "EXP.categories"),
    ),
  );
  p("leave", title, () =>
    leaving("EXP.categories", "Категория ещё не сохранена.|The category is not saved yet.", "EXP.categories", "EXP.categories"),
  );
  p("delete", title, () =>
    confirmAction(
      "Удалить «Кафе и рестораны»?|Delete “Cafes and restaurants”?",
      "Операции останутся без категории, и я снова спрошу об этих магазинах.|Its transactions stay without a category, and I’ll ask about these shops again.",
      "Удалить|Delete",
      "EXP.categories",
      "EXP.categories",
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.categories"));
});
groupOf(26, "EXP.rules", "EXP.settings", (p) => {
  const title = "Ваши ответы|Your answers";
  const page = (shop = "Продукты|Groceries") =>
    panel(
      note("По этим ответам я раскладываю новые операции.|I sort new transactions by these answers."),
      search("Найти магазин или человека|Find a shop or a person"),
    ) +
    panel(
      ...[
        ["Cart", "Зелёная лавка|Green Shop", shop, "EXP.rules.one"],
        ["Coffee", "Кофейня «Утро»|Morning Cafe", "Кафе и рестораны|Cafes and restaurants", "EXP.rules.one"],
        ["Swap", "Лена К.|Lena K.", "Не считать|Not counted", "EXP.rules.person"],
        ["Plus", "Марат С.|Marat S.", "Доход|Income", "EXP.rules.person"],
      ].map(([glyph, name, detail, to]) => operation(glyph, name, detail, "", to)),
    );
  p("", title, () => page());
  // An answer can be changed, not only forgotten.
  p("one", title, () =>
    sheet(
      "EXP.rules",
      "Зелёная лавка|Green Shop",
      note("Ответ дан 12 мая. По нему разложено 11 операций.|Answered on May 12. It has sorted 11 transactions."),
      category(0),
      go("Сохранить|Save", "EXP.rules.past"),
      del("Забыть ответ|Forget the answer", "EXP.rules.forget"),
      ghost("Отмена|Cancel", "EXP.rules"),
    ),
  );
  // An answer about a person has the transfers in the words of the bank.
  p("person", title, () =>
    sheet(
      "EXP.rules",
      "Лена К.|Lena K.",
      note("Ответ дан 12 мая. По нему разложено 2 операции.|Answered on May 12. It has sorted 2 transactions."),
      row("27 мая|May 27", "−20 000 ₸|−₸20,000"),
      note("PEREVOD LENA K.|PEREVOD LENA K."),
      row("12 мая|May 12", "−25 000 ₸|−₸25,000"),
      note("PEREVOD LENA K. PODAROK|PEREVOD LENA K. PODAROK"),
      choices(
        [
          ["Да, это трата|Yes, it is spending", "", "EXP.rules.person"],
          ["Нет, не считать|No, do not count it", "Свой счёт, в долг, вернули долг|Your own account, a loan, a loan paid back", "EXP.rules.person"],
        ],
        1,
      ),
      inert("Сохранить|Save"),
      del("Забыть ответ|Forget the answer", "EXP.rules.forget"),
      ghost("Отмена|Cancel", "EXP.rules"),
    ),
  );
  // A new answer always works for the next ones, the past ones wait for a word.
  p("past", title, () =>
    ask(
      "EXP.rules",
      "Поменять и прошлые покупки?|Change past purchases too?",
      "11 покупок в «Зелёная лавка» лежат в «Продуктах». Новые в любом случае попадут в «Дом».|11 purchases at Green Shop are in Groceries. New ones go to Home either way.",
      go("Поменять 11 покупок|Change 11 purchases", "EXP.rules.changed"),
      ghost("Только новые|Only new ones", "EXP.rules"),
    ),
  );
  p("changed", title, () => DS.toast(t("Поменяли 11 покупок|11 purchases changed"), { tone: "expenses" }) + page("Дом|Home"));
  p("forget", title, () =>
    confirmAction(
      "Забыть «Зелёная лавка»?|Forget “Green Shop”?",
      "Прошлые операции не изменятся. О следующей спрошу заново.|Past transactions do not change. I’ll ask about the next one.",
      "Забыть|Forget",
      "EXP.rules",
      "EXP.rules",
    ),
  );
  p("nothing", title, () =>
    nothing(
      "Найти магазин или человека|Find a shop or a person",
      "аптека|pharmacy",
      "Ответа о таком магазине или человеке пока нет.|There is no answer about such a shop or person yet.",
      go("Очистить поиск|Clear the search", "EXP.rules"),
    ),
  );
  p("empty", title, () =>
    outcome(
      "Inbox",
      "Ответов пока нет|No answers yet",
      "",
      "Они появятся, когда вы ответите на первые вопросы об операциях.|They appear once you answer the first questions about transactions.",
      go("К обзору|To the overview", "EXP.overview"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.rules"));
});

// The shared reminders with the two kinds of this section. The parts and the rules are theirs.
groupOf(26, "EXP.reminders", "EXP.settings", (p) => {
  const title = "Напоминания|Reminders";
  const setting = (glyph, name, rule, on, to) =>
    h("reminder.setting", "expenses", glyph, t(name), t(on ? rule : "Отключено|Off"), t(on ? "Обычная важность|Normal importance" : ""), on).replace(
      'class="rm-open"',
      'class="rm-open" data-jump="' + to + '"',
    );
  const list = (on = true) =>
    panel(
      h("reminder.group", t("По расписанию|On a schedule"), t("Приходит в свой день. Загрузили выписку, и до следующего раза тихо.|It comes on its day. Once a statement is uploaded, it stays quiet until the next one.")),
      setting("FileUp", "Загрузить выписку|Upload a statement", "Раз в месяц · следующее 14 июня|Every month · next on June 14", on, "EXP.reminders.statement"),
    ) +
    panel(
      h("reminder.group", t("По событию|After an event"), t("Приходит, если чеков давно не было. Добавили, и отсчёт начинается заново.|It comes when there have been no receipts for long. Add one, and the count starts again.")),
      setting("Camera", "Новые чеки|New receipts", "Если чеков нет 7 дней|After 7 days without a receipt", true, "EXP.reminders.receipts"),
    );
  const form = (name, ...content) =>
    sheet("EXP.reminders", name, ...content, ghost("Закрыть|Close", "EXP.reminders"));
  const importance = () =>
    h("reminder.question", t("Важность|Importance"), t("Низкая/Обычная/Высокая|Low/Normal/High").split("/"), 1);
  p("", title, () => list());
  p("off", title, () => list(false));
  p("statement", title, () =>
    form(
      "Загрузить выписку|Upload a statement",
      h("reminder.question", t("Как часто|How often"), t("Неделя/2 недели/Месяц|Week/2 weeks/Month").split("/"), 2),
      field("Первое напоминание|First reminder", "14 июня 2027|June 14, 2027"),
      note("Дальше каждый месяц: 14 июля, 14 августа.|Then every month: July 14, August 14."),
      importance(),
    ),
  );
  p("receipts", title, () =>
    form(
      "Новые чеки|New receipts",
      h(
        "reminder.days",
        t("Напомнить, если чеков нет|Remind me after no receipts for"),
        t("3 дня/7 дней/14 дней/30 дней/Свой срок|3 days/7 days/14 days/30 days/My own").split("/"),
        1,
        t("Отсчёт идёт от последнего добавленного чека.|The count goes from the last receipt added."),
      ),
      importance(),
    ),
  );
});
