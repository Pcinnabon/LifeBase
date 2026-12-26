// Expenses, the first part: a bank statement from choosing the bank to the last question.
// Every bank but Freedom, every person and every sum is made up. Today is June 14, 2027.
const MAY = "Май 2027|May 2027",
  CARD = "Freedom · •• 4412";
const choices = (options, chosen = -1, disabled = false) =>
  '<div class="ds-choices ' +
  tone +
  '">' +
  options
    .map(([name, detail, to], i) => {
      const html = DS.choice("option" + seq++, t(name), i === chosen, t(detail || ""));
      return disabled ? html.replace("<button", "<button disabled") : jump(html, to);
    })
    .join("") +
  "</div>";
const busy = (name) =>
  DS.button("next", t(name), "primary", "", tone, true);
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
        "Загрузите выписку банка: я разложу траты по категориям, а о непонятном спрошу один раз.|Upload a bank statement: I’ll sort your spending by category and ask once about anything unclear.",
        go("Загрузить выписку|Upload a statement", "EXP.upload.first"),
        alt("Добавить чек или трату|Add a receipt or an expense", "EXP.add"),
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
            t("Повторы пропущу.|I’ll skip repeated transactions."),
            actions(
              reading
                ? busy("Читаю выписку…|Reading the statement…")
                : offline
                  ? inert("Выбрать файл|Choose a file")
                  : go("Выбрать файл|Choose a file", "EXP.upload.reading"),
            ),
          ),
          note("Файл не храню: беру из него только операции и последние 4 цифры карты.|I don’t keep the file: I take only the transactions and the last 4 digits of the card."),
          own
            ? actions(ghost("Удалить банк|Delete the bank", "EXP.upload.delete"))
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
      "Добавлено 42 операции, сумма совпала с итогом банка. По категориям уже разложено 36, про остальные спрошу: например, считать ли перевод тратой.|42 transactions added, the sum matches the bank’s total. 36 are sorted by category already, I’ll ask about the rest: whether a transfer counts as spending, for example.",
      go("Ответить на 4 вопроса|Answer 4 questions", "EXP.sort.transfer"),
      alt("Позже, к обзору|Later, to the overview", "EXP.overview.questions"),
    ),
  );
  p("clear", title, () =>
    outcome(
      "Statement",
      "Выписка загружена|Statement uploaded",
      about,
      "Добавлено 42 операции, сумма совпала с итогом банка. Все разложены по категориям.|42 transactions added, the sum matches the bank’s total. All of them are sorted by category.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Загрузить ещё одну|Upload another one", "EXP.upload"),
    ),
  );
  p("repeat", title, () =>
    outcome(
      "Statement",
      "Новых операций нет|Nothing new",
      about,
      "Все операции этой выписки уже были загружены раньше. Второй раз я их не добавляю.|All transactions of this statement were uploaded before. I don’t add them twice.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Выбрать другой файл|Choose another file", "EXP.upload"),
    ),
  );
  // One page for everything that was read in part, whatever the reason and the bank: what is
  // wrong in a sentence, the rows if they are known, and the same two ways out.
  const partly = (detail, ...rows) =>
    summary("Прочиталось не всё|Not everything was read", about, detail, "StatementProblem") +
    rows.map(([text, reason]) => h("expense.line", text, t(reason))).join("") +
    actions(
      go("Исправить через нейросеть|Fix it with an assistant", "EXP.fix"),
      alt("Добавить как есть|Add it as it is", "EXP.result.added"),
      ghost("Не добавлять|Don’t add", "EXP.upload"),
    );
  p("partly", title, () =>
    partly(
      "До итога банка не хватает 3 900 ₸. Вот что не получилось прочитать.|₸3,900 is missing from the bank’s total. This is what could not be read.",
      ["24.05.2027 OPLATA KOFE 3 3 9OO,OO KZT", "Сумма напечатана с ошибкой|The sum is misprinted"],
    ),
  );
  p("sums", title, () =>
    partly(
      "До итога банка не хватает 3 900 ₸, но какой операции нет, в выписке не видно.|₸3,900 is missing from the bank’s total, but the statement does not show which transaction it is.",
    ),
  );
  p("added", title, () =>
    outcome(
      "Statement",
      "Операции добавлены|Transactions added",
      about,
      "Добавлено всё, что прочиталось. Остальное можно записать вручную.|Everything that was read is added. The rest can be written down by hand.",
      go("К обзору за май|To May’s overview", "EXP.overview.past"),
      alt("Записать вручную|Write it down", "EXP.add.manual"),
    ),
  );
});

// The same three steps wherever an assistant helps: a new bank, a statement read in part,
// receipts. An answer that does not fit always looks the same: why, and notes to send back.
const assistant = (id, { before = "", request, sendTitle, send, upload, asIs }, state = {}) => {
  const { ready = true, copied = false, checking = false, failed = "" } = state;
  const first = before ? 2 : 1;
  return panel(
    before,
    j(
      "step",
      first,
      t("Скопируйте запрос|Copy the request"),
      t(request),
      actions(
        (ready && !copied ? go : alt)(copied ? "Скопировано|Copied" : "Скопировать запрос|Copy the request", id + ".copied"),
        alt("Скачать файлом|Download as a file", id + ".copied"),
      ),
    ),
    j("step", first + 1, t(sendTitle), t(send) + " " + t("Я ничего нейросети не отправляю, это делаете вы.|I send the assistant nothing, you do.")),
    j(
      "step",
      first + 2,
      t("Загрузите ответ|Upload the answer"),
      failed ? "" : t(upload),
      (failed ? h("text.error", t(failed)) : "") +
        actions(
          failed ? go("Скопировать замечания|Copy the notes", id + ".wrong") : "",
          checking
            ? busy("Проверяю ответ…|Checking the answer…")
            : (copied && !failed ? go : alt)("Выбрать файл с ответом|Choose the answer file", id + ".checking"),
          alt("Вставить текст|Paste the text", id + ".paste"),
          failed && asIs ? ghost("Добавить как есть|Add it as it is", asIs) : "",
        ),
    ),
  );
};
const pasteAnswer = (id, format) =>
  sheet(
    id + ".copied",
    "Вставить текст|Paste the text",
    note("Скопируйте ответ нейросети целиком. Слова вокруг JSON не мешают.|Copy the whole answer. Words around the JSON do no harm."),
    field("Ответ нейросети|The assistant’s answer", "{ &quot;format&quot;: &quot;lifebase." + format + "&quot;, …"),
    go("Проверить|Check", id + ".checking"),
    ghost("Отмена|Cancel", id + ".copied"),
  );
const SEND_STATEMENT = {
  sendTitle: "Отправьте его нейросети вместе с выпиской|Send it to an assistant with the statement",
  send: "Подойдёт любая, которая открывает PDF. О непонятных строках она спросит вас. В выписке есть ваше имя и номер счёта, их можно закрасить.|Any assistant that opens a PDF will do. It asks you about rows it does not understand. The statement has your name and account number, you can black them out.",
};

// The statement is still open, nobody chooses it again. For a bank of the member's own the
// answer also corrects its template.
groupOf(26, "EXP.fix", "EXP.result.partly", (p) => {
  const title = "Исправить через нейросеть|Fix with an assistant";
  const page = (state) =>
    assistant(
      "EXP.fix",
      {
        request: "В нём сказано, чего не хватает и что уже прочитано.|It says what is missing and what has been read.",
        ...SEND_STATEMENT,
        upload: "Сверю его с выпиской и покажу, что нашлось. Без вас ничего не добавлю.|I’ll check it against the statement and show what was found. Nothing is added without you.",
        asIs: "EXP.result.added",
      },
      state,
    );
  p("", title, () => page());
  p("copied", title, () => page({ copied: true }));
  p("paste", title, () => pasteAnswer("EXP.fix", "statement"));
  p("checking", title, () => page({ copied: true, checking: true }));
  p("wrong", title, () =>
    page({ copied: true, failed: "До итога банка всё ещё не хватает 1 200 ₸. Отправьте замечания нейросети, и она поищет ещё.|₸1,200 is still missing from the bank’s total. Send the notes to the assistant, and it will look again." }),
  );
  p("right", title, () =>
    panel(
      summary(
        "Всё сошлось|Everything adds up",
        CARD + " · 1–31 мая|" + CARD + " · May 1–31",
        "Вместе с тем, что нашлось, сумма совпала с итогом банка.|With what was found, the sum matches the bank’s total.",
      ),
      heading("Нашлось|Found"),
      move("KOFE 3", "24 мая|May 24", "−3 900 ₸|−₸3,900"),
      actions(
        go("Добавить операции|Add the transactions", "EXP.result"),
        ghost("Загрузить другой ответ|Load another answer", "EXP.fix.copied"),
      ),
    ),
  );
});

// One page for every file that does not fit. Only the title and the sentence differ, their
// list is on the sheet 9.26.
groupOf(26, "EXP.failed", "EXP.upload", (p) => {
  const title = "Загрузить выписку|Upload a statement";
  const failed = (name, detail, image = "StatementProblem", first = go("Выбрать другой файл|Choose another file", "EXP.upload.reading")) =>
    outcome(image, name, "", detail, first, alt("Выбрать другой банк|Choose another bank", "EXP.upload"));
  p("", title, () =>
    failed(
      "Это не выписка Freedom|This is not a Freedom statement",
      "Проверьте, тот ли банк выбран и тот ли файл. Ничего не добавлено.|Check the bank and the file. Nothing was added.",
    ),
  );
  p("locked", title, () =>
    failed(
      "Файл защищён паролем|The file has a password",
      "Сохраните выписку без пароля и выберите её снова. Пароль я не спрашиваю.|Save the statement without a password and choose it again. I never ask for the password.",
    ),
  );
  p("network", title, () =>
    failed(
      "Не получилось загрузить|The upload failed",
      "Проверьте подключение. Файл выбран, выбирать его снова не нужно.|Check your connection. The file is chosen, no need to choose it again.",
      "WifiOff",
      go("Повторить|Try again", "EXP.upload.reading"),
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
  // Back to the question before, with its answer. The arrow does not move the words.
  const previous = (to) =>
    ghost("Предыдущий|Previous", to).replace(">", ' data-previous>' + art.ArrowLeft);
  // Only a shop is remembered without being asked to.
  const question = ({ n, name, detail, bank, body, save, remember, on = false, to = "EXP.sort", back = "", next = "Пропустить|Skip", skip = back ? to : "EXP.sort.later", error = "" }) =>
    panel(
      summary(name, n + " из 4|" + n + " of 4", detail),
      bank ? note("В выписке: " + bank + "|On the statement: " + bank) : "",
      body,
      remember
        ? h(
            "expense.remember",
            t("Запомнить ответ|Remember the answer"),
            t(on ? remember : "В следующий раз спрошу снова.|I’ll ask again next time."),
            on,
          )
        : "",
      error ? h("text.error", t(error)) : "",
      actions(
        save === "busy"
          ? busy("Сохраняем…|Saving…")
          : save
            ? go("Сохранить|Save", to)
            : inert("Сохранить|Save"),
        back
          ? '<div class="ex-ways">' + previous(back) + ghost(next, skip) + "</div>"
          : ghost(next, skip),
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
      remember: chosen < 0 ? "" : "Следующие переводы «Лена К.» отмечу так же.|I’ll mark the next transfers to “Lena K.” the same way.",
      save: chosen >= 0,
      ...extra,
    });
  // Every purchase is a tap away: the question itself stays short. A category is offered by
  // the name of the shop, otherwise the shop stays without one until the member chooses.
  const shop = (opened) =>
    question({
      n: 2,
      name: "Что вы покупаете в «Зелёная лавка»?|What do you buy at “Green Shop”?",
      detail: "−11 780 ₸|−₸11,780",
      bank: "ZELENAYA LAVKA ALMATY",
      body:
        alt("3 операции|3 transactions", opened ? "EXP.sort" : "EXP.sort.opened") +
        (opened
          ? [
              ["8 мая|May 8", "−4 260 ₸|−₸4,260"],
              ["10 мая|May 10", "−2 520 ₸|−₸2,520"],
              ["12 мая|May 12", "−5 000 ₸|−₸5,000"],
            ]
              .map(([day, value]) => row(day, value))
              .join("")
          : "") +
        pickTitle("Выберите категорию|Choose a category") +
        choice("Без категории/" + categories.replace("|", "|Without a category/"), opened ? 0 : 1) +
        field("Как называть|What to call it", "Зелёная лавка|Green Shop") +
        ghost("Это не трата|This is not spending", "EXP.sort.aside"),
      remember: "Об этом магазине больше не спрошу.|I won’t ask about this shop again.",
      on: true,
      back: "EXP.sort.answered",
      save: true,
      to: "EXP.sort.money",
    });
  p("", title, () => shop(false));
  p("opened", title, () => shop(true));
  p("transfer", title, () => transfer(-1));
  p("spent", title, () => transfer(0));
  p("aside", title, () => transfer(1));
  p("several", title, () =>
    question({
      n: 1,
      name: "3 перевода «Лена К.»: считать тратой?|3 transfers to “Lena K.”: count them as spending?",
      detail: "−60 000 ₸ за май|−₸60,000 in May",
      // The words of the bank stand under every transfer, before any answer.
      body:
        [
          ["4 мая|May 4", "−15 000 ₸|−₸15,000", "PEREVOD LENA K. DOLG"],
          ["12 мая|May 12", "−25 000 ₸|−₸25,000", "PEREVOD LENA K. PODAROK"],
          ["27 мая|May 27", "−20 000 ₸|−₸20,000", "PEREVOD LENA K."],
        ]
          .map(([day, value, bank]) => row(day, value) + note(bank + "|" + bank))
          .join("") +
        choices([...kinds, ["Они разные|They differ", "Спросить о каждом отдельно|Ask about each one", "EXP.sort.transfer"]]),
      save: false,
    }),
  );
  // Reached with Previous: the answer is chosen already and can be changed.
  p("answered", title, () => transfer(1, { next: "Следующий|Next", skip: "EXP.sort" }));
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
      remember: "Следующие деньги от «Марат С.» отмечу так же.|I’ll mark the next money from “Marat S.” the same way.",
      save: true,
      back: "EXP.sort",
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
          ["Нет, запишу покупки вручную|No, I’ll write purchases down", "Снятие в траты не войдёт|The withdrawal is not counted"],
        ],
        1,
      ),
      remember: "Так будет со всеми снятиями наличных.|All cash withdrawals will be marked this way.",
      save: true,
      back: "EXP.sort.money",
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
      go("К обзору за май|To May’s overview", "EXP.overview.past") + previous("EXP.sort.cash"),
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
      previous("EXP.sort.transfer"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("failed", title, () => retry("Проверьте подключение.|Check your connection.", "EXP.sort.transfer"));
});

// A bank the section does not know. An assistant describes its statement once.
groupOf(26, "EXP.bank", "EXP.upload", (p) => {
  const title = "Новый банк|New bank";
  const page = ({ file = true, ...state } = {}) =>
    assistant(
      "EXP.bank",
      {
        before:
          note("Нейросеть один раз опишет, как устроена выписка вашего банка. Дальше я буду читать такие выписки без неё.|An assistant describes once how the statement of your bank is laid out. From then on I read these statements without it.") +
          j(
            "step",
            1,
            t("Выберите выписку|Choose a statement"),
            file ? "" : t("PDF из приложения банка. На ней я проверю шаблон.|A PDF from the bank’s app. I’ll try the template on it."),
            (file ? h("expense.file", "vypiska-may.pdf", t("184 КБ|184 KB")) : "") +
              actions((file ? alt : go)(file ? "Выбрать другую|Choose another" : "Выбрать выписку|Choose a statement", "EXP.bank.file")),
          ),
        request: "В нём правила: что описать и в каком виде прислать.|It holds the rules: what to describe and how to answer.",
        ...SEND_STATEMENT,
        upload: "Прочитаю по нему выписку и покажу, что получилось. Без вас ничего не сохраню.|I’ll read the statement by it and show what I found. Nothing is saved without you.",
        asIs: "EXP.result.added",
      },
      { ready: file, ...state },
    );
  p("", title, () => page({ file: false }));
  p("file", title, () => page());
  p("copied", title, () => page({ copied: true }));
  p("paste", title, () => pasteAnswer("EXP.bank", "bank"));
  p("checking", title, () => page({ copied: true, checking: true }));
  p("wrong", title, () =>
    page({ copied: true, failed: "До итога банка не хватает 15 350 ₸. Отправьте замечания нейросети, и она поправит шаблон.|₸15,350 is missing from the bank’s total. Send the notes to the assistant, and it will correct the template." }),
  );
  p("right", title, () =>
    panel(
      summary(
        "Всё сошлось|Everything adds up",
        "1–31 мая|May 1–31",
        "Сумма операций совпала с итогом банка: шаблон читает правильно.|The sum matches the bank’s total: the template reads right.",
      ),
      row("Списано|Spent", "187 300 ₸|₸187,300"),
      row("Зачислено|Received", "480 000 ₸|₸480,000"),
      field("Название банка|Name of the bank", "Пример Банк|Sample Bank"),
      actions(
        go("Сохранить банк и добавить операции|Save the bank and add them", "EXP.result.clear"),
        ghost("Загрузить другой ответ|Load another answer", "EXP.bank.copied"),
      ),
    ) +
    panel(
      heading("Операции из выписки|Transactions of the statement"),
      move("Зелёная лавка|Green Shop", "31 мая|May 31", "−4 260 ₸|−₸4,260"),
      move("Кофейня «Утро»|Morning Cafe", "31 мая|May 31", "−1 890 ₸|−₸1,890"),
      move("Лена К.|Lena K.", "30 мая · Перевод|May 30 · Transfer", "−10 000 ₸|−₸10,000"),
      move("Зарплата|Salary", "28 мая|May 28", "+480 000 ₸|+₸480,000"),
      alt("Показать ещё|Show more", "EXP.bank.right"),
    ),
  );
  p("leave", title, () =>
    leaving("EXP.bank.right", "Банк ещё не сохранён.|The bank is not saved yet.", "EXP.result.clear", "EXP.upload"),
  );
});
