// Expenses, the first part: a bank statement from choosing the bank to the last question.
// Every bank but Freedom, every person and every sum is made up. Today is June 14, 2027.
const MAY = "Май 2027|May 2027",
  CARD = "Freedom · •• 4412";
const choices = (options, chosen = -1, disabled = false) =>
  '<div class="ds-choices expenses">' +
  options
    .map(([name, detail, to], i) => {
      const html = DS.choice("option" + seq++, t(name), i === chosen, t(detail || ""));
      return disabled ? html.replace("<button", "<button disabled") : jump(html, to);
    })
    .join("") +
  "</div>";
const busy = (name) =>
  DS.button("next", t(name), "primary", "", "expenses", true);
const inert = (name) =>
  DS.button("next", t(name), "primary").replace("<button", "<button disabled");
const pickTitle = (name) => h("expense.title", t(name));
const move = (name, detail, value) =>
  h("expense.move", t(name), t(detail), t(value));
// A row of the list: the category is its icon, what needs an answer says so.
const operation = (glyph, name, detail, value, to = "EXP.item") =>
  h("expense.operation", glyph, t(name), t(detail), t(value), to);
const latest = [
  ["Cart", "Зелёная лавка|Green Shop", "31 мая · Продукты · 9 товаров|May 31 · Groceries · 9 items", "−4 260 ₸|−₸4,260", "EXP.item.receipt"],
  ["Coffee", "Кофейня «Утро»|Morning Cafe", "31 мая · Кафе и рестораны|May 31 · Cafes and restaurants", "−1 890 ₸|−₸1,890"],
  ["Fuel", "АЗС «Север»|North Fuel", "30 мая · Топливо|May 30 · Fuel", "−15 000 ₸|−₸15,000"],
  ["Swap", "Лена К.|Lena K.", "29 мая · Не считается|May 29 · Not counted", "−10 000 ₸|−₸10,000", "EXP.item.transfer"],
];
const recent = [
  ["Cart", "Зелёная лавка|Green Shop", "Сегодня · Продукты · 9 товаров|Today · Groceries · 9 items", "−4 260 ₸|−₸4,260", "EXP.item.receipt"],
  ["Coffee", "Кофейня «Утро»|Morning Cafe", "Сегодня · Кафе и рестораны|Today · Cafes and restaurants", "−1 890 ₸|−₸1,890"],
  ["Fuel", "АЗС «Север»|North Fuel", "Вчера · Топливо · в обработке|Yesterday · Fuel · pending", "−15 000 ₸|−₸15,000"],
  ["Gift", "Цветы|Flowers", "Вчера · Подарки · наличные|Yesterday · Gifts · cash", "−6 000 ₸|−₸6,000", "EXP.item.manual"],
];
// Everything that fails or ends is a page with a drawing: what happened, then what to do.
const outcome = (image, title, caption, detail, ...buttons) =>
  summary(title, caption, detail, image) + actions(...buttons);

// Four main pages share the tabs, the settings of the section are a button in the bar.
const mainPage = (on) => ({
  on,
  tabs: [
    ["Обзор|Overview", "EXP.overview"],
    ["Операции|Transactions", "EXP.list"],
    ["Магазины|Shops", "EXP.shops"],
    ["Товары|Products", "EXP.goods"],
  ],
  tools: () => jump(DS.barIcon("settings", "Settings", t("Настройка трат|Expenses settings")), "EXP.settings"),
});

const period = (name, before) =>
  j("period", t(name), t("Предыдущий месяц|Previous month"), t("Следующий месяц|Next month")).replace(
    "<button",
    before ? '<button data-jump="' + before + '"' : "<button",
  );
// A month without transactions, the switch stays to leave it.
const emptyMonth = () =>
  period("Октябрь 2026|October 2026") +
  outcome(
    "Receipt",
    "За октябрь операций нет|Nothing in October",
    "",
    "Загрузите выписку за этот месяц или запишите трату вручную.|Upload a statement of this month or write an expense down.",
    go("Загрузить выписку|Upload a statement", "EXP.upload"),
    alt("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
  );

groupOf(26, "EXP.overview", "", (p) => {
  const title = "Траты|Expenses";
  const nav = mainPage(0);
  // The section always opens on the current month. A statement leads to its own month.
  const june = [
    ["Cart", "Продукты|Groceries", "58 900 ₸|₸58,900", "Осталось 61 100 ₸ из 120 000 ₸|₸61,100 left of ₸120,000", 49],
    ["Fuel", "Топливо|Fuel", "34 500 ₸|₸34,500", "Осталось 5 500 ₸ из 40 000 ₸|₸5,500 left of ₸40,000", 86],
    ["Coffee", "Кафе и рестораны|Cafes and restaurants", "21 100 ₸|₸21,100", "Осталось 28 900 ₸ из 50 000 ₸|₸28,900 left of ₸50,000", 42],
    ["Gift", "Подарки|Gifts", "6 000 ₸|₸6,000", "5 % трат|5% of spending", 5],
    ["House", "Дом|Home", "4 450 ₸|₸4,450", "3 % трат|3% of spending", 3],
    ["Heart", "Здоровье|Health", "3 450 ₸|₸3,450", "3 % трат|3% of spending", 3],
  ];
  const month = ({ questions = false, may = questions } = {}) =>
    panel(
      period(may ? MAY : "Июнь 2027|June 2027", may ? "" : "EXP.overview.past"),
      may
        ? summary(
            "214 600 ₸|₸214,600",
            "",
            "На 18 400 ₸ меньше, чем месяцем раньше. Доход 480 000 ₸.|₸18,400 less than the month before. Income ₸480,000.",
          )
        : summary(
            "128 400 ₸|₸128,400",
            "",
            "На 12 600 ₸ меньше, чем к 14 мая. Доход 40 000 ₸.|₸12,600 less than by May 14. Income ₸40,000.",
          ),
      actions(
        go("Загрузить выписку|Upload a statement", "EXP.upload"),
        alt("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
        alt("Чеки через нейросеть|Receipts with an assistant", "EXP.ai"),
      ),
    ) +
    (questions
      ? h(
          "expense.ask",
          t("4 вопроса о новых операциях|4 questions about new transactions"),
          t("Переводы войдут в траты, только если вы так ответите.|Transfers count as spending only if you say so."),
          t("Ответить|Answer"),
          "EXP.sort.transfer",
        )
      : "") +
    j(
      "split",
      panel(
        heading("Категории|Categories"),
        ...(!may ? june : [
          questions
            ? ["Cart", "Продукты|Groceries", "86 620 ₸|₸86,620", "Осталось 33 380 ₸ из 120 000 ₸|₸33,380 left of ₸120,000", 72]
            : ["Cart", "Продукты|Groceries", "98 400 ₸|₸98,400", "Осталось 21 600 ₸ из 120 000 ₸|₸21,600 left of ₸120,000", 82],
          ["Coffee", "Кафе и рестораны|Cafes and restaurants", "61 200 ₸|₸61,200", "Больше лимита на 11 200 ₸|₸11,200 over the limit", 100, true],
          ["Fuel", "Топливо|Fuel", "34 500 ₸|₸34,500", "Осталось 5 500 ₸ из 40 000 ₸|₸5,500 left of ₸40,000", 86],
          ["House", "Дом|Home", "20 500 ₸|₸20,500", "10 % трат|10% of spending", 10],
          // A purchase nobody has sorted yet is spending already.
          ...(questions
            ? [["Tag", "Без категории|Without a category", "11 780 ₸|₸11,780", "Ждёт вашего ответа|Waits for your answer", 5]]
            : []),
        ]).map(([glyph, name, value, detail, share, over]) =>
          h("expense.category", glyph, t(name), t(value), t(detail), share, over),
        ),
      ) +
        panel(
          heading("Каждый месяц · 23 490 ₸|Every month · ₸23,490"),
          move("Аренда гаража|Garage rent", "Следующий раз 1 июля|Next on July 1", "20 000 ₸|₸20,000"),
          move("Музыка по подписке|Music subscription", "Следующий раз 18 июня|Next on June 18", "3 490 ₸|₸3,490"),
        ),
      panel(
        heading("По дням|By day"),
        j(
          "bars",
          may
            ? [6, 11, 0, 4, 9, 21, 14, 3, 0, 8, 5, 17, 25, 7, 2, 0, 12, 6, 30, 10, 4, 9, 19, 14, 3, 6, 0, 8, 12, 5, 9]
            : [5, 14, 3, 0, 7, 2, 4, 18, 9, 6, 8, 5, 21, 6, ...Array(16).fill(0)],
          may ? ["1", "15", "31"] : ["1", "15", "30"],
          t(may ? "До 23 200 ₸|Up to ₸23,200" : "До 24 700 ₸|Up to ₸24,700"),
          t("Траты по дням|Spending by day"),
        ),
      ) +
        panel(
          heading("По месяцам|By month"),
          j(
            "bars",
            may ? [205, 241, 188, 226, 233, 214.6] : [241, 188, 226, 233, 214.6, 128.4],
            t(may ? "Дек/Мар/Май|Dec/Mar/May" : "Янв/Мар/Июн|Jan/Mar/Jun").split("/"),
            t("До 241 000 ₸|Up to ₸241,000"),
            t("Траты по месяцам|Spending by month"),
          ),
        ) +
        panel(
          heading("Последние операции|Latest transactions"),
          ...(may ? latest : recent).map((row) => operation(...row)),
          alt("Все операции|All transactions", "EXP.list"),
        ),
    );
  p("", title, () => month(), "", nav);
  p("past", title, () => month({ may: true }), "", nav);
  p(
    "empty",
    title,
    () =>
      period("Июнь 2027|June 2027", "EXP.overview.past") +
      outcome(
        "Receipt",
        "За июнь операций пока нет|Nothing in June yet",
        "",
        "Последняя выписка загружена за май. Июньские траты появятся с новой выпиской, чеком или записью.|The last statement is for May. June’s spending comes with a new statement, a receipt or a note of yours.",
        go("Посмотреть май|See May", "EXP.overview.past"),
        alt("Загрузить выписку|Upload a statement", "EXP.upload"),
        alt("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
      ),
    "",
    nav,
  );
  p("loading", title, () => j("loading.chart"), "", nav);
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.overview"), "", nav);
  p("offline", title, () => offline("Показана сохранённая копия|This is a saved copy") + month(), "", nav);
  p("questions", title, () => month({ questions: true }), "", nav);
  p(
    "first",
    title,
    () =>
      outcome(
        "Receipt",
        "Куда уходят деньги?|Where does the money go?",
        "",
        "Загрузите выписку банка: раздел разложит траты по категориям, а о непонятном спросит один раз.|Upload a bank statement: your spending is sorted by category, and anything unclear is asked about once.",
        go("Загрузить выписку|Upload a statement", "EXP.upload.first"),
        alt("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
        alt("Чеки через нейросеть|Receipts with an assistant", "EXP.ai"),
      ),
    "",
    nav,
  );
});

groupOf(26, "EXP.upload", "EXP.overview", (p) => {
  const title = "Загрузить выписку|Upload a statement";
  const earlier = [
    ["Апрель 2027|April 2027", CARD, "38 операций|38 transactions"],
    ["Март 2027|March 2027", CARD, "45 операций|45 transactions"],
    ["Февраль 2027|February 2027", "Пример Банк · •• 7730|Sample Bank · •• 7730", "29 операций|29 transactions"],
  ];
  const statement = ([name, detail, value]) =>
    h("expense.statement", t(name), t(detail), t(value), "EXP.upload.one");
  const page = ({ own = false, first = false, reading = false, offline = false } = {}) => {
    const locked = reading || offline;
    const banks = [["Freedom", "", "EXP.upload"]];
    if (!first)
      banks.push(["Пример Банк|Sample Bank", "Читается по вашему шаблону|Read by your template", "EXP.upload.own"]);
    return (
      j(
        "split",
        panel(
          pickTitle("Выберите банк|Choose the bank"),
          choices(banks, own ? 1 : 0, locked),
          note("Шаблон для другого банка составит нейросеть, инструкция внутри.|An AI assistant makes a template for another bank, the steps are inside."),
          alt("Моего банка нет в списке|My bank is not in the list", "EXP.bank"),
        ),
        panel(
          j(
            "step",
            1,
            own
              ? t("Закажите выписку|Order a statement")
              : t("Откройте карту в приложении Freedom|Open the card in the Freedom app"),
            own
              ? t("За нужный период, в приложении или на сайте банка.|For the period you need, in the bank’s app or on its site.")
              : t("Закажите там выписку за нужный период.|Order a statement there for the period you need."),
          ),
          j("step", 2, t("Сохраните её в PDF|Save it as a PDF"), t("Скан или фото не подойдут.|A scan or a photo will not do.")),
          j(
            "step",
            3,
            t("Выберите файл|Choose the file"),
            t("Повторы раздел пропустит сам.|Repeated transactions are skipped."),
            actions(
              reading
                ? busy("Читаем выписку…|Reading the statement…")
                : offline
                  ? inert("Выбрать файл|Choose a file")
                  : go("Выбрать файл|Choose a file", "EXP.upload.reading"),
            ),
          ),
          note("Файл не хранится: раздел берёт из него только операции и последние 4 цифры карты.|The file is not kept: only the transactions and the last 4 digits of the card are taken from it."),
          own
            ? actions(
                ghost("Обновить шаблон|Update the template", "EXP.bank.fix"),
                ghost("Удалить банк|Delete the bank", "EXP.upload.delete"),
              )
            : "",
        ),
      ) +
      (first
        ? ""
        : panel(
            heading("Загруженные выписки|Uploaded statements"),
            ...earlier.map(statement),
            alt("Показать все · 14|Show all · 14", "EXP.upload.all"),
          ))
    );
  };
  p("", title, () => page());
  p("own", title, () => page({ own: true }));
  p("first", title, () => page({ first: true }), "EXP.overview.first");
  p("reading", title, () => page({ reading: true }));
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.upload"));
  p("offline", title, () =>
    offline("Загрузить выписку можно, когда появится сеть|You can upload a statement once you’re online") + page({ offline: true }),
  );
  p(
    "all",
    "Загруженные выписки|Uploaded statements",
    () =>
      panel(
        heading("2027"),
        ...[...earlier, ["Январь 2027|January 2027", CARD, "41 операция|41 transactions"]].map(statement),
      ) +
      panel(
        heading("2026"),
        ...[
          ["Декабрь 2026|December 2026", CARD, "52 операции|52 transactions"],
          ["Ноябрь 2026|November 2026", CARD, "36 операций|36 transactions"],
        ].map(statement),
        alt("Показать ещё|Show more", "EXP.upload.all"),
      ),
    "EXP.upload",
  );
  p("one", title, () =>
    sheet(
      "EXP.upload",
      "Апрель 2027|April 2027",
      row("Период|Period", "1–30 апреля|April 1–30"),
      row("Карта|Card", CARD),
      row("Загружена|Uploaded", "2 мая|May 2"),
      row("Операции|Transactions", "38"),
      row("Сумма и итог банка|Sum and the bank’s total", "Совпали|Match"),
      alt("Показать операции|Show the transactions", "EXP.list"),
      del("Отменить загрузку|Undo the upload", "EXP.upload.undo"),
      ghost("Закрыть|Close", "EXP.upload"),
    ),
  );
  p("undo", title, () =>
    ask(
      "EXP.upload",
      "Отменить загрузку?|Undo the upload?",
      "Удалятся 38 операций этой выписки. Покупки с чеками останутся.|38 transactions of this statement will be deleted. Purchases with receipts stay.",
      del("Отменить загрузку|Undo the upload", "EXP.upload.undone"),
      ghost("Оставить|Keep", "EXP.upload"),
    ),
  );
  p("undone", title, () => toast("Загрузка отменена|Upload undone") + page());
  p("delete", title, () =>
    confirmAction(
      "Удалить «Пример Банк»?|Delete “Sample Bank”?",
      "Удалится только шаблон. Загруженные операции останутся.|Only the template is deleted. Uploaded transactions stay.",
      "Удалить банк|Delete the bank",
      "EXP.upload",
      "EXP.upload.own",
    ),
  );
});

// What came of a file. The page takes the place of the upload, Back leads to the overview.
groupOf(26, "EXP.result", "EXP.overview", (p) => {
  const title = "Загрузить выписку|Upload a statement";
  const about = CARD + " · 1–31 мая|" + CARD + " · May 1–31";
  p("", title, () =>
    outcome(
      "Statement",
      "Выписка загружена|Statement uploaded",
      about,
      "Добавлено 42 операции, их сумма совпала с итогом банка в конце выписки. 36 раздел разложил сам, об остальных спросит: например, считать ли перевод тратой.|42 transactions added, their sum matches the total the bank has printed at the end. 36 are sorted already. You’ll be asked about the rest: whether a transfer counts as spending, for example.",
      go("Ответить на 4 вопроса|Answer 4 questions", "EXP.sort.transfer"),
      alt("Позже, к обзору|Later, to the overview", "EXP.overview.questions"),
    ),
  );
  p("clear", title, () =>
    outcome(
      "Statement",
      "Выписка загружена|Statement uploaded",
      about,
      "Добавлено 42 операции, их сумма совпала с итогом банка в конце выписки. Все разложены по категориям.|42 transactions added, their sum matches the total the bank has printed at the end. All of them are sorted by category.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Загрузить ещё одну|Upload another one", "EXP.upload"),
    ),
  );
  p("repeat", title, () =>
    outcome(
      "Statement",
      "Новых операций нет|Nothing new",
      about,
      "Все 42 операции этой выписки уже есть в разделе. Второй раз они не добавились.|All 42 transactions of this statement are here already. They were not added twice.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Выбрать другой файл|Choose another file", "EXP.upload"),
    ),
  );
  // Not everything was read: nothing goes into the section until the member says so.
  p("partly", title, () =>
    outcome(
      "StatementProblem",
      "Прочиталось не всё|Not everything was read",
      about,
      "Прочитано 40 операций, 2 строки прочитать не удалось. Пока ничего не добавлено.|40 transactions were read, 2 rows could not be. Nothing is added yet.",
      go("Добавить 40 операций|Add 40 transactions", "EXP.result.added"),
      alt("Посмотреть 2 строки|See the 2 rows", "EXP.result.rows"),
      ghost("Не добавлять|Don’t add", "EXP.upload"),
    ),
  );
  p("rows", title, () =>
    sheet(
      "EXP.result.partly",
      "Что не прочиталось|What was not read",
      note("Так эти строки напечатаны в выписке. Записать их вручную можно после добавления остальных.|This is how the statement has them. You can write them down by hand after the rest is added."),
      h("expense.line", "18.05.2027 POKUPKA SEVER-7", t("Не нашлась сумма|No sum was found")),
      h("expense.line", "31.05.2027 POKUPKA 3 9OO,OO KZT", t("Сумма напечатана с ошибкой|The sum is misprinted")),
      ghost("Закрыть|Close", "EXP.result.partly"),
    ),
  );
  p("added", title, () =>
    outcome(
      "Statement",
      "Операции добавлены|Transactions added",
      about,
      "Добавлено всё, что прочиталось. Остальное можно записать вручную.|Everything that was read is added. The rest can be written down by hand.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Записать вручную|Write them down", "EXP.add"),
    ),
  );
  p("sums", title, () =>
    outcome(
      "StatementProblem",
      "Сумма не совпала с итогом банка|The sum differs from the bank’s total",
      about,
      "В конце выписки банк напечатал: списано 243 500 ₸. У 42 прочитанных операций вышло 239 600 ₸. Не хватает 3 900 ₸: скорее всего, одна строка не прочиталась. Пока ничего не добавлено.|At the end of the statement the bank has printed: spent ₸243,500. The 42 transactions that were read make ₸239,600. ₸3,900 is missing: most likely one row was not read. Nothing is added yet.",
      go("Добавить 42 операции|Add 42 transactions", "EXP.result.added"),
      ghost("Не добавлять|Don’t add", "EXP.upload"),
    ),
  );
  p("own", title, () =>
    outcome(
      "StatementProblem",
      "Прочиталось не всё|Not everything was read",
      "Пример Банк · 1–31 мая|Sample Bank · May 1–31",
      "Прочитано 25 операций, 6 строк прочитать не удалось. Похоже, банк изменил вид выписки. Пока ничего не добавлено.|25 transactions were read, 6 rows could not be. The bank may have changed its statement. Nothing is added yet.",
      go("Обновить шаблон|Update the template", "EXP.bank.fixFile"),
      alt("Добавить 25 операций|Add 25 transactions", "EXP.result.added"),
      ghost("Посмотреть 6 строк|See the 6 rows", "EXP.result.rows"),
      ghost("Не добавлять|Don’t add", "EXP.upload.own"),
    ),
  );
});

// Nothing was added: the title says why, the first button is the way on.
groupOf(26, "EXP.failed", "EXP.upload", (p) => {
  const title = "Загрузить выписку|Upload a statement";
  const again = () => go("Выбрать другой файл|Choose another file", "EXP.upload.reading");
  p("", title, () =>
    outcome(
      "StatementProblem",
      "Это не выписка Freedom|This is not a Freedom statement",
      "",
      "Проверьте, тот ли банк выбран и тот ли файл. Ничего не добавлено.|Check the bank and the file. Nothing was added.",
      again(),
      alt("Выбрать другой банк|Choose another bank", "EXP.upload"),
      ghost("Моего банка нет в списке|My bank is not in the list", "EXP.bank"),
    ),
  );
  for (const [key, name, detail] of [
    [
      "locked",
      "Файл защищён паролем|The file has a password",
      "Сохраните выписку без пароля и выберите её снова. Пароль LifeBase не спрашивает.|Save the statement without a password and choose it again. LifeBase never asks for the password.",
    ],
    [
      "scan",
      "В файле нет текста|The file has no text",
      "Это скан или фото. Закажите выписку в PDF в приложении банка.|It is a scan or a photo. Order a statement in PDF in the bank’s app.",
    ],
    [
      "size",
      "Файл слишком большой|The file is too big",
      "Подойдёт PDF до 10 МБ. Закажите выписку за меньший период.|A PDF up to 10 MB will do. Order a statement for a shorter period.",
    ],
    [
      "empty",
      "В выписке нет операций|No transactions in the statement",
      "Банк ничего не напечатал за этот период. Закажите выписку за другой.|The bank has printed nothing for this period. Order a statement for another one.",
    ],
  ])
    p(key, title, () => outcome("StatementProblem", name, "", detail, again(), alt("К загрузке|Back to uploading", "EXP.upload")));
  p("network", title, () =>
    outcome(
      "WifiOff",
      "Не получилось загрузить|The upload failed",
      "",
      "Проверьте подключение. Файл выбран, выбирать его снова не нужно.|Check your connection. The file is chosen, no need to choose it again.",
      go("Повторить|Try again", "EXP.upload.reading"),
      alt("К загрузке|Back to uploading", "EXP.upload"),
    ),
  );
});

// One question at a time, transfers and big sums first. An answer is saved at once.
groupOf(26, "EXP.sort", "EXP.overview", (p) => {
  const title = "Вопросы|Questions";
  const kinds = [
    ["Да, это трата|Yes, it is spending", "Покупка, услуга, подарок|A purchase, a service, a gift", "EXP.sort.spent"],
    ["Нет, не считать|No, do not count it", "Свой счёт, в долг, вернули долг|Your own account, a loan, a loan paid back", "EXP.sort.aside"],
  ];
  const categories = "Продукты/Кафе/Топливо/Дом/Здоровье/Подарки/Развлечения/Другое|Groceries/Cafes/Fuel/Home/Health/Gifts/Entertainment/Other";
  const question = ({ n, name, detail, bank, body, save, remember, to = "EXP.sort.saved", error = "" }) =>
    panel(
      summary(name, n + " из 4|" + n + " of 4", detail),
      bank ? note("В выписке: " + bank + "|On the statement: " + bank) : "",
      body,
      remember ? h("expense.remember", t("Запомнить ответ|Remember the answer"), t(remember)) : "",
      error ? h("text.error", t(error)) : "",
      actions(
        save === "busy"
          ? busy("Сохраняем…|Saving…")
          : save
            ? go("Сохранить|Save", to)
            : inert("Сохранить|Save"),
        ghost("Пропустить|Skip", "EXP.sort.later"),
      ),
    ).replace('class="jr-panel"', 'class="jr-panel ex-question"');
  const transfer = (chosen, extra = {}) =>
    question({
      n: 1,
      name: "Перевод «Лена К.»: считать тратой?|Transfer to “Lena K.”: count it as spending?",
      detail: "−25 000 ₸ · 12 мая|−₸25,000 · May 12",
      bank: "PEREVOD LENA K.",
      body:
        choices(kinds, chosen) +
        (chosen === 0
          ? pickTitle("Выберите категорию|Choose a category") + choice(categories, 5) + field("За что|What for", "Подарок маме|A gift for Mom")
          : "") +
        (chosen === 1
          ? note("Перевод останется в операциях, но в траты и доходы не войдёт.|The transfer stays among the transactions but counts neither as spending nor as income.")
          : ""),
      remember: chosen < 0 ? "" : "Следующие переводы «Лена К.» раздел отметит так же.|The next transfers to “Lena K.” will be marked the same way.",
      save: chosen >= 0,
      ...extra,
    });
  const shop = () =>
    question({
      n: 2,
      name: "Что вы покупаете в «Зелёная лавка»?|What do you buy at “Green Shop”?",
      detail: "−11 780 ₸ · 3 операции|−₸11,780 · 3 transactions",
      bank: "ZELENAYA LAVKA ALMATY",
      body:
        pickTitle("Выберите категорию|Choose a category") +
        choice(categories, 0) +
        field("Как называть|What to call it", "Зелёная лавка|Green Shop") +
        ghost("Это не трата|This is not spending", "EXP.sort.aside"),
      remember: "Об этом магазине раздел больше не спросит.|You won’t be asked about this shop again.",
      save: true,
      to: "EXP.sort.money",
    });
  p("", title, shop);
  p("transfer", title, () => transfer(-1));
  p("spent", title, () => transfer(0));
  p("aside", title, () => transfer(1));
  p("several", title, () =>
    question({
      n: 1,
      name: "3 перевода «Лена К.»: считать тратой?|3 transfers to “Lena K.”: count them as spending?",
      detail: "−60 000 ₸ за май|−₸60,000 in May",
      body:
        [
          ["4 мая|May 4", "−15 000 ₸|−₸15,000"],
          ["12 мая|May 12", "−25 000 ₸|−₸25,000"],
          ["27 мая|May 27", "−20 000 ₸|−₸20,000"],
        ]
          .map(([day, value]) => row(day, value))
          .join("") +
        choices([...kinds, ["Они разные|They differ", "Спросить о каждом отдельно|Ask about each one", "EXP.sort.transfer"]]),
      save: false,
    }),
  );
  p("saved", title, () =>
    DS.toast(t("«Лена К.»: не считать|“Lena K.”: not counted"), {
      tone: "expenses",
      action: t("Отменить|Undo"),
      to: "EXP.sort.aside",
    }) + shop(),
  );
  p("money", title, () =>
    question({
      n: 3,
      name: "Что за деньги от «Марат С.»?|What is the money from “Marat S.”?",
      detail: "+40 000 ₸ · 20 мая|+₸40,000 · May 20",
      bank: "POSTUPLENIE MARAT S.",
      body: choices(
        [
          ["Доход|Income", "Зарплата, подработка, проценты|A salary, a side job, interest"],
          ["Возврат за покупку|A refund", "Уменьшит траты в её категории|Lowers the spending of its category"],
          ["Не считать|Do not count it", "Вернули долг, перевод со своего счёта|A loan paid back, your own account"],
        ],
        2,
      ),
      remember: "Следующие деньги от «Марат С.» раздел отметит так же.|The next money from “Marat S.” will be marked the same way.",
      save: true,
      to: "EXP.sort.cash",
    }),
  );
  p("cash", title, () =>
    question({
      n: 4,
      name: "Снятие наличных: считать тратой?|Cash withdrawal: count it as spending?",
      detail: "−20 000 ₸ · 8 мая|−₸20,000 · May 8",
      body: choices(
        [
          ["Да, всю сумму сразу|Yes, the whole sum", "Попадёт в «Другое», категорию можно поменять|Goes to Other, you can change the category"],
          ["Нет, запишу покупки сам|No, I’ll write purchases down", "Снятие в траты не войдёт|The withdrawal is not counted"],
        ],
        1,
      ),
      remember: "Так будет со всеми снятиями наличных.|All cash withdrawals will be marked this way.",
      save: true,
      to: "EXP.sort.done",
    }),
  );
  p("saving", title, () => transfer(1, { save: "busy" }));
  p("error", title, () =>
    transfer(1, { error: "Ответ не сохранился. Проверьте подключение и повторите.|The answer was not saved. Check your connection and try again." }),
  );
  p("done", title, () =>
    outcome(
      "CircleCheck",
      "Всё разобрано|All sorted",
      "",
      "Траты за май посчитаны целиком: 214 600 ₸.|May is counted in full: ₸214,600.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
    ),
  );
  p("later", title, () =>
    outcome(
      "Statement",
      "Остальное потом|The rest can wait",
      "",
      "3 вопроса будут ждать в обзоре. Покупки уже посчитаны, переводы в траты пока не входят.|3 questions wait in the overview. Purchases are counted already, transfers are not yet.",
      go("К обзору за май|To May’s overview", "EXP.overview.questions"),
      alt("Вернуться к вопросам|Back to the questions", "EXP.sort"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("failed", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.sort.transfer"));
});

// A bank the section does not know. An assistant describes its statement once.
groupOf(26, "EXP.bank", "EXP.upload", (p) => {
  const title = "Новый банк|New bank";
  const steps = ({ file = false, copied = false, checking = false, failed = "", noted = false, scan = false, fix = false } = {}) =>
    panel(
      note(
        fix
          ? "Нейросеть получит прежний шаблон и поправит в нём только то, что изменил банк. Пока вы не сохраните новый, работает прежний.|The assistant gets the old template and corrects only what the bank has changed. The old one works until you save the new one."
          : "Нейросеть один раз опишет, как устроена выписка вашего банка. Дальше раздел читает эти выписки сам.|An assistant describes once how the statement of your bank is laid out. From then on the section reads these statements itself.",
      ),
      j(
        "step",
        1,
        t("Выберите выписку|Choose a statement"),
        file || scan ? "" : t("PDF из приложения банка. На ней раздел проверит шаблон.|A PDF from the bank’s app. The template is tried on it."),
        (scan ? h("text.error", t("В файле нет текста: это скан или фото. Закажите выписку в PDF в приложении банка.|The file has no text: it is a scan or a photo. Order a statement in PDF in the bank’s app.")) : "") +
          (file ? h("expense.file", "vypiska-may.pdf", t("184 КБ|184 KB")) : "") +
          actions(
            file
              ? alt("Выбрать другую|Choose another", "EXP.bank.file")
              : go("Выбрать выписку|Choose a statement", "EXP.bank.file"),
          ),
      ),
      j(
        "step",
        2,
        t("Скопируйте запрос|Copy the request"),
        t(
          fix
            ? "В нём правила и прежний шаблон: операции, которых нет в этой выписке, не потеряются.|It holds the rules and the old template, so transactions missing from this statement are not lost."
            : "В нём правила: что описать и в каком виде прислать.|It holds the rules: what to describe and how to answer.",
        ),
        actions(
          (file && !copied ? go : alt)(copied ? "Скопировано|Copied" : "Скопировать запрос|Copy the request", "EXP.bank.copied"),
          alt("Скачать файлом|Download as a file", "EXP.bank.copied"),
        ),
      ),
      j(
        "step",
        3,
        t("Отправьте его нейросети вместе с выпиской|Send it to an assistant with the statement"),
        t("Подойдёт любая, которая открывает PDF. О непонятных строках она спросит вас. В выписке есть ваше имя и номер счёта, их можно закрасить. LifeBase нейросети ничего не отправляет, это делаете вы.|Any assistant that opens a PDF will do. It asks you about rows it does not understand. The statement has your name and account number, you can black them out. LifeBase sends the assistant nothing, you do."),
      ),
      j(
        "step",
        4,
        t("Загрузите ответ|Upload the answer"),
        failed ? "" : t("Раздел прочитает по нему выписку и покажет, что получилось. Пока ничего не сохраняется.|The section reads the statement by it and shows what it found. Nothing is saved yet."),
        (failed ? h("text.error", t(failed)) : "") +
          actions(
            noted ? go("Скопировать замечания для нейросети|Copy the notes for the assistant", "EXP.bank.invalid") : "",
            checking
              ? busy("Читаем выписку…|Reading the statement…")
              : (copied && !noted ? go : alt)("Выбрать файл с ответом|Choose the answer file", "EXP.bank.checking"),
            alt("Вставить текст|Paste the text", "EXP.bank.paste"),
          ),
      ),
    );
  p("", title, () => steps());
  p("file", title, () => steps({ file: true }));
  p("copied", title, () => steps({ file: true, copied: true }));
  p("checking", title, () => steps({ file: true, copied: true, checking: true }));
  p("scan", title, () => steps({ scan: true }));
  p("paste", title, () =>
    sheet(
      "EXP.bank.copied",
      "Вставить текст|Paste the text",
      note("Скопируйте ответ нейросети целиком. Слова вокруг JSON не мешают.|Copy the whole answer. Words around the JSON do no harm."),
      field("Ответ нейросети|The assistant’s answer", '{ "format": "lifebase.bank", …'.replaceAll('"', "&quot;")),
      go("Проверить|Check", "EXP.bank.checking"),
      ghost("Отмена|Cancel", "EXP.bank.copied"),
    ),
  );
  p("foreign", title, () =>
    steps({ file: true, copied: true, failed: "Шаблона банка здесь нет. Отправьте нейросети запрос из шага 2.|There is no template of a bank here. Send the assistant the request from step 2." }),
  );
  p("invalid", title, () =>
    steps({ file: true, copied: true, noted: true, failed: "По этому шаблону не нашлось ни одной операции. Отправьте замечания нейросети, и она пришлёт исправленный.|No transactions were found by this template. Send the notes to the assistant, and it will correct the template." }),
  );
  const found = (right) =>
    panel(
      summary(
        right ? "44 операции|44 transactions" : "39 операций|39 transactions",
        "1–31 мая|May 1–31",
        right
          ? "Их сумма совпала с итогом банка в конце выписки: шаблон читает правильно.|Their sum matches the total the bank has printed at the end: the template reads right."
          : "",
      ),
      right
        ? ""
        : h("text.error", t("5 строк не прочитались, поэтому сумма меньше итога банка в конце выписки на 15 350 ₸. Отправьте замечания нейросети, и она поправит шаблон.|5 rows could not be read, so the sum is ₸15,350 less than the total at the end of the statement. Send the notes to the assistant, and it will correct the template.")),
      row("Списано|Spent", right ? "187 300 ₸|₸187,300" : "171 950 ₸|₸171,950"),
      row("Зачислено|Received", "480 000 ₸|₸480,000"),
      field("Название банка|Name of the bank", "Пример Банк|Sample Bank"),
      right
        ? actions(
            go("Сохранить банк и добавить операции|Save the bank and add them", "EXP.result.clear"),
            ghost("Загрузить другой ответ|Load another answer", "EXP.bank.copied"),
          )
        : actions(
            go("Скопировать замечания|Copy the notes", "EXP.bank.wrong"),
            alt("Загрузить новый ответ|Load a new answer", "EXP.bank.copied"),
            ghost("Всё равно сохранить|Save anyway", "EXP.result.added"),
          ),
      right ? "" : note("В замечаниях есть начало выписки. Длинные номера в нём скрыты.|The notes hold the start of the statement. Long numbers in it are hidden."),
    ) +
    panel(
      heading("Операции из выписки|Transactions of the statement"),
      move("Зелёная лавка|Green Shop", "31 мая|May 31", "−4 260 ₸|−₸4,260"),
      move("Кофейня «Утро»|Morning Cafe", "31 мая|May 31", "−1 890 ₸|−₸1,890"),
      move("Лена К.|Lena K.", "30 мая · Перевод|May 30 · Transfer", "−10 000 ₸|−₸10,000"),
      move("Зарплата|Salary", "28 мая|May 28", "+480 000 ₸|+₸480,000"),
      alt("Показать ещё|Show more", right ? "EXP.bank.right" : "EXP.bank.wrong"),
    );
  p("right", title, () => found(true));
  p("wrong", title, () => found(false));
  p("leave", title, () =>
    leaving("EXP.bank.right", "Банк ещё не сохранён.|The bank is not saved yet.", "EXP.result.clear", "EXP.upload"),
  );
  const update = "Обновить шаблон|Update the template";
  p("fix", update, () => steps({ fix: true }), "EXP.upload.own");
  // Straight from the result: the statement is still here, nobody chooses it again.
  p("fixFile", update, () => steps({ fix: true, file: true }), "EXP.result.own");
  p(
    "fixRight",
    update,
    () =>
      panel(
        summary(
          "31 операция|31 transactions",
          "1–31 мая · Пример Банк|May 1–31 · Sample Bank",
          "Прежний шаблон прочитал 25. Теперь прочитано всё, сумма совпала с итогом банка в конце выписки.|The old template read 25. Now everything is read, and the sum matches the total the bank has printed at the end.",
        ),
        actions(
          go("Сохранить и добавить 31 операцию|Save and add 31 transactions", "EXP.result.clear"),
          ghost("Загрузить другой ответ|Load another answer", "EXP.bank.fixFile"),
        ),
      ) +
      panel(
        heading("Раньше не читались|Not read before"),
        move("Аптека «Мята»|Mint Pharmacy", "29 мая|May 29", "−3 450 ₸|−₸3,450"),
        move("Автобус|Bus", "27 мая|May 27", "−200 ₸|−₸200"),
        move("Лена К.|Lena K.", "24 мая · Перевод|May 24 · Transfer", "−10 000 ₸|−₸10,000"),
        alt("Показать ещё 3|Show 3 more", "EXP.bank.fixRight"),
      ),
    "EXP.bank.fixFile",
  );
  p("fixed", "Обновить шаблон|Update the template", () =>
    outcome(
      "Statement",
      "Шаблон обновлён|Template updated",
      "Пример Банк|Sample Bank",
      "Уже загруженные операции не изменятся. Если они прочитаны неверно, отмените ту загрузку и загрузите выписку снова.|Transactions uploaded earlier do not change. If they were read wrong, undo that upload and upload the statement again.",
      go("К загрузке выписок|To uploading", "EXP.upload.own"),
    ),
    "EXP.upload.own",
  );
});
