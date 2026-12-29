// Home and kitchen, the second part: the menu of the week, recipes that an assistant brings,
// the people who keep the storage together and the settings.
const DAYS =
  "Сегодня/Завтра/Среда, 16 июня/Четверг, 17 июня/Пятница, 18 июня/Суббота, 19 июня/Воскресенье, 20 июня|Today/Tomorrow/Wednesday, June 16/Thursday, June 17/Friday, June 18/Saturday, June 19/Sunday, June 20";
const day0 = (index) => DAYS.split("|").map((part) => part.split("/")[index]).join("|");

groupOf(27, "STO.menu", "", (p) => {
  const nav = stoPage(1, 0);
  const plus = () => h("storage.add", t("Добавить блюдо|Add a dish"), "STO.menu.choose");
  const dish = (name, detail, portion, to = "STO.menu.dish", done = false) =>
    stoRow(done ? "Check" : "ChefHat", name, detail, portion, to);
  const omelette = () => dish("Омлет с сыром|Cheese omelette", "Не хватает: Яйца|Missing: Eggs", "2 порции|2 portions");
  const soup = () => dish("Суп с рисом|Rice soup", "Не хватает: Картофель, Морковь|Missing: Potatoes, Carrots", "4 порции|4 portions");
  const buckwheat = (done) =>
    dish(
      "Гречка с курицей|Buckwheat with chicken",
      done ? "Приготовлено|Cooked" : "Всё есть дома|Everything is at home",
      "2 порции|2 portions",
      done ? "STO.menu.cookedDish" : "STO.menu.dish",
      done,
    );
  // What spoils soon stands next to the dish of today: it may well be the next one.
  const eatFirst = () =>
    panel(
      heading("Съесть первым|Eat first"),
      item("Куриное филе|Chicken fillet", "До 15 июня|Until June 15", "820 г|820 g"),
      item("Сметана|Sour cream", "До 15 июня|Until June 15", "180 г|180 g"),
      item("Огурцы|Cucumbers", "До 16 июня|Until June 16", "400 г|400 g"),
      alt("Что приготовить|What to cook", "STO.recipes"),
    );
  const week = ({ planned = true, done = false, soon = true, add = plus } = {}) =>
    [0, 1, 2, 3, 4, 5, 6]
      .map((index) => {
        const meals = !planned ? "" : index === 0 ? buckwheat(done) : index === 1 ? omelette() : index === 3 ? soup() : "";
        return panel(heading(day0(index)), meals, add(meals)) + (index === 0 && soon ? eatFirst() : "");
      })
      .join("");
  p("", stoTitle, () => week(), "", nav);
  p("empty", stoTitle, () => week({ planned: false, soon: false }), "", nav);
  p(
    "offline",
    stoTitle,
    () =>
      offline("Показана сохранённая копия|This is a saved copy") +
      week({ add: (meals) => (meals ? "" : hint("Не выбрано|Nothing chosen")) }),
    "",
    nav,
  );
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.menu"), "", nav);
  p("choose", stoTitle, () =>
    card(
      "STO.menu",
      day0(2),
      search("Найти рецепт|Find a recipe"),
      dish("Курица в сметане|Chicken in sour cream", "35 мин · Всё есть дома, использует то, что скоро испортится|35 min · Everything is at home, uses what spoils soon", "", "STO.menu"),
      dish("Гречка с курицей|Buckwheat with chicken", "40 мин · Всё есть дома|40 min · Everything is at home", "", "STO.menu"),
      dish("Омлет с сыром|Cheese omelette", "15 мин · Не хватает 1 продукта|15 min · 1 product missing", "", "STO.menu"),
      dish("Суп с рисом|Rice soup", "50 мин · Не хватает 2 продуктов|50 min · 2 products missing", "", "STO.menu"),
    ),
  );
  p("chooseNothing", stoTitle, () =>
    card(
      "STO.menu",
      day0(2),
      search("Найти рецепт|Find a recipe", "плов|pilaf"),
      note("Такого рецепта нет. Проверьте название или спросите нейросеть.|No such recipe. Check the name or ask an assistant."),
      alt("Показать все рецепты|Show every recipe", "STO.menu.choose"),
      alt("Спросить нейросеть|Ask an assistant", "STO.ai"),
    ),
  );
  p("chooseEmpty", stoTitle, () =>
    card(
      "STO.menu",
      day0(2),
      note("Рецептов пока нет. Спросите нейросеть, что приготовить из того, что есть дома.|No recipes yet. Ask an AI assistant what to cook from what is at home."),
      go("Спросить нейросеть|Ask an assistant", "STO.ai"),
    ),
  );
  const open = () => alt("Открыть рецепт|Open the recipe", "STO.recipe");
  p("dish", stoTitle, () =>
    card(
      "STO.menu",
      "Гречка с курицей|Buckwheat with chicken",
      hint("Всё есть дома|Everything is at home"),
      portions(2),
      h("storage.select", t("День|Day"), t(day0(0))),
      go("Приготовили|Cooked it", "STO.menu.cooked"),
      open(),
      ghost("Убрать из меню|Take off the menu", "STO.menu.empty"),
    ),
  );
  // What was counted has gone, only the food kept by eye is asked about.
  p("cooked", stoTitle, () =>
    card(
      "STO.menu",
      "Гречка с курицей|Buckwheat with chicken",
      note("Списано: Куриное филе 400 г, Сметана 100 г|Taken out: Chicken fillet 400 g, Sour cream 100 g"),
      heading("Ещё есть?|Is there still some?"),
      hint("Количество этих продуктов я не считаю. Отметьте, что осталось.|I don’t count these. Say how much is left."),
      pickTitle("Гречка|Buckwheat"),
      segments("Есть/Мало/Нет|Enough/Low/None", 1),
      pickTitle("Соль|Salt"),
      segments("Есть/Мало/Нет|Enough/Low/None", 0),
      go("Готово|Done", "STO.menu.done"),
    ),
  );
  p("done", stoTitle, () => week({ done: true }), "", nav);
  p("cookedDish", stoTitle, () =>
    card(
      "STO.menu.done",
      "Гречка с курицей|Buckwheat with chicken",
      hint("Приготовлено|Cooked"),
      alt("Вернуть продукты|Put the food back", "STO.menu"),
      open(),
      ghost("Убрать из меню|Take off the menu", "STO.menu.remove"),
    ),
  );
  p("remove", stoTitle, () =>
    confirmAction(
      "Убрать из меню?|Take it off the menu?",
      "Продукты этого блюда вернутся в остатки.|The food of this dish goes back to the storage.",
      "Убрать из меню|Take off the menu",
      "STO.menu.empty",
      "STO.menu.cookedDish",
      "danger",
      "STO.menu.done",
    ),
  );
});

groupOf(27, "STO.recipes", "", (p) => {
  const nav = stoPage(1, 1);
  const askAi = (as = alt) => as("Спросить нейросеть|Ask an assistant", "STO.ai");
  const one = (name, detail) => stoRow("ChefHat", name, detail, "", "STO.recipe");
  const list = () =>
    panel(search("Найти рецепт|Find a recipe"), actions(askAi())) +
    panel(
      one("Курица в сметане|Chicken in sour cream", "35 мин · Всё есть дома, использует то, что скоро испортится|35 min · Everything is at home, uses what spoils soon"),
      one("Гречка с курицей|Buckwheat with chicken", "40 мин · Всё есть дома|40 min · Everything is at home"),
      one("Омлет с сыром|Cheese omelette", "15 мин · Не хватает 1 продукта|15 min · 1 product missing"),
      one("Суп с рисом|Rice soup", "50 мин · Не хватает 2 продуктов|50 min · 2 products missing"),
    );
  p("", stoTitle, list, "", nav);
  p("saved", stoTitle, () => toast("Сохранено 2 рецепта|2 recipes saved") + list(), "", nav);
  p(
    "nothing",
    stoTitle,
    () =>
      nothing(
        "Найти рецепт|Find a recipe",
        "плов|pilaf",
        "Такого рецепта пока нет. Проверьте название или спросите нейросеть.|There is no such recipe yet. Check the name or ask an assistant.",
        askAi(go),
        alt("Показать все рецепты|Show every recipe", "STO.recipes"),
      ),
    "",
    nav,
  );
  p(
    "empty",
    stoTitle,
    () =>
      outcome(
        "Shelf",
        "Что будем готовить?|What shall we cook?",
        "",
        "Нейросеть предложит блюда из того, что есть дома, и начнёт с продуктов, которые скоро испортятся.|An AI assistant suggests dishes from what is at home, starting with the food that spoils soon.",
        askAi(go),
      ),
    "",
    nav,
  );
  p("loading", stoTitle, () => j("loading"), "", nav);
  p("error", stoTitle, () => retry("Проверьте подключение.|Check your connection.", "STO.recipes"), "", nav);
});

groupOf(27, "STO.recipe", "STO.recipes", (p) => {
  const title = "Омлет с сыром|Cheese omelette";
  const fact = (name, detail, value, missing) => h("storage.fact", t(name), t(detail), t(value), missing);
  const page = () =>
    panel(
      heading("15 мин|15 min"),
      portions(2),
      h("storage.select", t("День|Day"), t(day0(0))),
      go("Добавить в меню|Add to the menu", "STO.recipe.added"),
    ) +
    panel(
      heading("Продукты|Ingredients"),
      fact("Яйца|Eggs", "не хватает|missing", "5 шт|5 pcs", true),
      fact("Молоко|Milk", "", "100 мл|100 ml"),
      fact("Сыр|Cheese", "", "80 г|80 g"),
      fact("Сметана|Sour cream", "скоро испортится|spoils soon", "40 г|40 g"),
      fact("Зелень|Greens", "можно без этого|optional", ""),
    ) +
    panel(
      heading("Как готовить|How to cook"),
      h(
        "storage.steps",
        t(
          "Взбить яйца с молоком и щепоткой соли./Вылить на разогретую сковороду, убавить огонь./Через 5 минут посыпать сыром и накрыть крышкой./Подавать со сметаной.|Beat the eggs with the milk and a pinch of salt./Pour into a hot pan and turn the heat down./After 5 minutes add the cheese and cover./Serve with sour cream.",
        ).split("/"),
      ),
    ) +
    actions(del("Удалить рецепт|Delete the recipe", "STO.recipe.delete"));
  p("", title, page);
  p("added", title, () => toast("Добавлено в меню|Added to the menu") + page());
  p("loading", "Рецепты|Recipes", () => j("loading"));
  p("error", "Рецепты|Recipes", () => retry("Проверьте подключение.|Check your connection.", "STO.recipe"));
  p("delete", title, () =>
    confirmAction(
      "Удалить «Омлет с сыром»?|Delete “Cheese omelette”?",
      "Блюдо исчезнет и из меню.|The dish leaves the menu too.",
      "Удалить рецепт|Delete the recipe",
      "STO.recipes",
      "STO.recipe",
    ),
  );
});

// The steps are the ones of Expenses: copy the request, send it, load the answer.
groupOf(27, "STO.ai", "STO.recipes", (p) => {
  const title = "Рецепты от нейросети|Recipes from an assistant";
  const wishesStep = (wishes) =>
    j(
      "step",
      1,
      t("Скажите, что хочется|Say what you feel like"),
      t("Порций может быть каждый раз по-разному.|The number of portions can be different every time."),
      portions(2) +
        field("Пожелания|Wishes", wishes) +
        hint("Например: быстро, без молочного, для гостей|For example: quick, no dairy, for guests"),
    );
  const steps = (state, wishes = "") =>
    assistant(
      "STO.ai",
      {
        before: wishesStep(wishes),
        request:
          "В нём список того, что у вас дома, без имён и магазинов. Первыми стоят продукты, которые скоро испортятся.|It has the list of what is at home, without names or shops. What spoils soon comes first.",
        sendTitle: "Отправьте его нейросети|Send it to an assistant",
        send: "Подойдёт любая: ChatGPT, Claude или другая.|Any will do: ChatGPT, Claude or another one.",
        upload: "Лишние слова вокруг рецептов не мешают.|Words around the recipes do no harm.",
      },
      state,
    );
  const wish = "Быстро, без духовки|Quick, without the oven";
  p("", title, () => steps());
  p("copied", title, () => steps({ copied: true }, wish));
  p("copyFailed", title, () =>
    panel(
      wishesStep(wish),
      j(
        "step",
        2,
        t("Скопируйте запрос|Copy the request"),
        "",
        h("text.error", t("Скопировать не удалось. Выделите текст и скопируйте его сами или скачайте файлом.|Could not copy. Select the text and copy it yourself, or download it as a file.")) +
          field("Запрос|Request", "Составь рецепты на 2 порции из того, что есть дома: …|Suggest recipes for 2 from what is at home: …") +
          actions(go("Скачать файлом|Download as a file", "STO.ai.copied"), alt("Попробовать ещё раз|Try again", "STO.ai.copied")),
      ),
    ),
  );
  p("paste", title, () => pasteAnswer("STO.ai", "recipes"));
  p("checking", title, () => steps({ copied: true, checking: true }, wish));
  // Why, in one phrase, and two ways out: notes to send back or another answer.
  p("wrong", title, () =>
    steps(
      { copied: true, failed: "Ответ обрывается на втором рецепте. Отправьте замечания нейросети или загрузите ответ ещё раз.|The answer breaks off at the second recipe. Send the notes to the assistant or upload the answer again." },
      wish,
    ),
  );
  p("found", title, () =>
    panel(
      heading("3 рецепта|3 recipes"),
      hint("Снимите отметку с того, что не нужно. Рецепт с тем же названием обновится.|Clear what you do not need. A recipe with the same name is updated."),
      h("expense.read", t("Курица в сметане|Chicken in sour cream"), t("35 мин · 6 продуктов|35 min · 6 products"), "", true, "", "", "", tone),
      h("expense.read", t("Омлет с сыром|Cheese omelette"), t("15 мин · 5 продуктов · обновится|15 min · 5 products · gets updated"), "", true, "", "", "", tone),
      h("expense.read", t("Салат с огурцами|Cucumber salad"), t("10 мин · 4 продукта|10 min · 4 products"), "", false, "", "", "", tone),
      go("Сохранить рецепты: 2|Save the recipes: 2", "STO.recipes.saved"),
      ghost("Назад|Back", "STO.ai.copied"),
    ),
  );
});

groupOf(27, "STO.settings", "STO.overview", (p) => {
  const title = "Настройки|Settings";
  const SAME = "Все видят одни и те же остатки, список и меню.|Everybody sees the same food, list and menu.";
  const me = () => j("member", t("Лена|Lena"), t("вы|you"), 4);
  const people = (...others) =>
    panel(
      heading("Кто ведёт склад|Who keeps this storage"),
      me(),
      ...others,
      hint(SAME),
      actions(
        alt("Пригласить|Invite", "STO.settings.invite"),
        others.length ? ghost("Выйти с общего склада|Leave the shared storage", "STO.settings.leave") : "",
      ),
    );
  const rest = () =>
    panel(
      task("Категории|Categories", "Как сортируются продукты|How the food is sorted", "STO.categories", "Shapes"),
      task("Что запомнено|What is remembered", "Как узнавать покупки в чеках|How purchases are recognized", "STO.rules", "BookCheck"),
      task("Чеки|Receipts", "Что из них попало на склад|What of them went to the storage", "STO.receipts.done", "ReceiptText"),
      task("Напоминания|Reminders", "О чём напоминать на «Сегодня»|What to remind of on Today", "STO.reminders", "Bell"),
    );
  const artem = () => j("member", t("Артём|Artem"), "", 5);
  p("", title, () => people(artem()) + rest());
  p("alone", title, () => people() + rest());
  // The server keeps only a hash of the link, so it is shown once.
  p("invite", title, () =>
    sheet(
      "STO.settings",
      "Ссылка готова|The link is ready",
      note("Работает один раз, до 21 июня. Показывается только сейчас.|Works once, until June 21. It is shown only now."),
      h("member.copy", t("Ссылка|Link"), "https://example.test/storage/join/demo", t("Скопировать|Copy")),
      hint(
        "Кто войдёт по ней, увидит остатки, меню, список и названия покупок. Цены и магазины из ваших чеков останутся у вас.|Whoever joins by it sees the food, the menu, the list and the names of purchases. The prices and shops of your receipts stay with you.",
      ),
      go("Скопировать|Copy", "STO.settings.copied"),
      ghost("Готово|Done", "STO.settings"),
    ),
  );
  p("copied", title, () => toast("Ссылка скопирована|Link copied") + people(artem()) + rest());
  p("full", title, () =>
    panel(
      heading("Кто ведёт склад|Who keeps this storage"),
      me(),
      artem(),
      hint("И ещё 8 человек. Больше 10 на одном складе не помещается.|And 8 more. A storage holds no more than 10 people."),
      actions(inert("Пригласить|Invite"), ghost("Выйти с общего склада|Leave the shared storage", "STO.settings.leave")),
    ) + rest(),
  );
  p("leave", title, () =>
    confirmAction(
      "Выйти с общего склада?|Leave the shared storage?",
      "Остатки останутся у остальных, а у вас начнётся свой пустой склад.|The others keep what there is, and you start with an empty storage of your own.",
      "Выйти|Leave",
      "STO.overview.first",
      "STO.settings",
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.settings"));
});

groupOf(27, "STO.join", "STO.overview", (p) => {
  const title = "Общий склад|Shared storage";
  const SHARED =
    "Одни остатки, список покупок и меню на всех. Что и когда куплено, видят все. Цены и магазин видит только тот, кто добавил чек.|One storage, shopping list and menu for everybody. What was bought and when is seen by all. Only the owner of a receipt sees its prices and shop.";
  const WHO = "Вас зовут: Лена, Артём|Invited by: Lena, Artem";
  const enter = () => go("Открыть склад|Open the storage", "STO.overview");
  p("", title, () =>
    outcome("Shelf", title, WHO, SHARED, go("Присоединиться|Join", "STO.overview"), ghost("Не сейчас|Not now", "STO.overview.first")),
  );
  p("own", title, () =>
    outcome(
      "Shelf",
      title,
      WHO,
      "У вас уже есть свой склад. При входе на общий он удалится вместе с остатками, меню и рецептами.|You already have a storage of your own. Joining deletes it with its food, menu and recipes.",
      go("Удалить своё и присоединиться|Delete mine and join", "STO.overview", "danger"),
      alt("Оставить своё|Keep mine", "STO.overview"),
    ),
  );
  p("mine", title, () =>
    outcome("Shelf", "Вы уже здесь|You are here already", "", "Это ссылка на ваш же склад.|The link leads to your own storage.", enter()),
  );
  p("broken", title, () =>
    outcome(
      "CircleAlert",
      "Ссылка не работает|The link does not work",
      "",
      "Она уже использована или устарела. Попросите новую.|It has been used or is out of date. Ask for a new one.",
      enter(),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.join"));
});

groupOf(27, "STO.categories", "STO.settings", (p) => {
  const title = "Категории|Categories";
  const own = ["Package", "Для кота|For the cat"];
  p("", title, () =>
    panel(
      ...[...FOOD, own].map(([glyph, name]) => stoRow(glyph, name, "", "", "STO.categories.edit")),
      go("Добавить категорию|Add a category", "STO.categories.new"),
    ),
  );
  const form = (name, value, error, ...more) =>
    sheet(
      "STO.categories",
      name,
      field("Название|Name", value, error),
      value && !error ? go("Сохранить|Save", "STO.categories") : inert("Сохранить|Save"),
      ghost("Отмена|Cancel", "STO.categories"),
      ...more,
    );
  p("new", title, () => form("Новая категория|New category", "", ""));
  p("wrong", title, () => form("Новая категория|New category", "Бакалея|Groceries", "Такое название уже есть.|There is one with this name already."));
  p("edit", title, () => form("Переименовать|Rename", "Для кота|For the cat", "", del("Удалить|Delete", "STO.categories.delete")));
  p("delete", title, () =>
    confirmAction(
      "Удалить «Для кота»?|Delete “For the cat”?",
      "Товары останутся, но без этой категории.|The items stay, without this category.",
      "Удалить|Delete",
      "STO.categories",
      "STO.categories.edit",
      "danger",
      "STO.categories",
    ),
  );
  p("leave", title, () => leaving("STO.categories", "Название не сохранено.|The name is not saved.", "STO.categories", "STO.categories"));
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.categories"));
});

groupOf(27, "STO.rules", "STO.settings", (p) => {
  const title = "Что запомнено|What is remembered";
  const rule = (name, detail) => line(name, detail, "STO.rules.forget");
  p("", title, () =>
    panel(
      rule("Молоко «Луговое» 1 л|Meadow milk 1 l", "Молоко|Milk"),
      rule("Филе куриное охл., кг|Chilled chicken fillet, kg", "Куриное филе|Chicken fillet"),
      rule("Хлеб пшеничный|Wheat bread", "Хлеб|Bread"),
      rule("Пакет-майка|Carrier bag", "Не добавлять, видно только вам|Not added, only you see this"),
      alt("Показать ещё · 36|Show more · 36", "STO.rules"),
    ),
  );
  p("forget", title, () =>
    ask(
      "STO.rules",
      "Забыть «Хлеб пшеничный»?|Forget “Wheat bread”?",
      "В следующем чеке спрошу об этом снова. Остатки не изменятся.|I’ll ask about it in the next receipt. What is at home does not change.",
      go("Забыть|Forget", "STO.rules"),
      ghost("Отмена|Cancel", "STO.rules"),
    ),
  );
  p("empty", title, () =>
    outcome(
      "Shelf",
      "Ответов пока нет|No answers yet",
      "",
      "Здесь будут ваши ответы на вопросы о чеках.|Your answers about receipts will be here.",
      go("К обзору|To the overview", "STO.overview"),
    ),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () => retry("Проверьте подключение.|Check your connection.", "STO.rules"));
});

// The shared reminders with the three kinds of this section.
groupOf(27, "STO.reminders", "STO.settings", (p) => {
  const title = "Напоминания|Reminders";
  const setting = (glyph, name, rule, on, to, level = "Обычная важность|Normal importance") =>
    h("reminder.setting", tone, glyph, t(name), t(on ? rule : "Отключено|Off"), t(on ? level : ""), on).replace(
      'class="rm-open"',
      'class="rm-open" data-jump="' + to + '"',
    );
  const list = (on = true) =>
    panel(
      h("reminder.group", t("По сроку|By a date"), t("Приходит за день до срока. Съели или убрали товар, и напоминания нет.|It comes a day before the date. Eat it or take it out, and there is no reminder.")),
      setting("Timer", "Срок годности|Good until", "За 1 день до срока|1 day before the date", on, "STO.reminders.expiry"),
    ) +
    panel(
      h("reminder.group", t("По событию|After an event"), t("Приходит, пока есть повод, и уходит само.|It comes while there is a reason and leaves by itself.")),
      setting("ReceiptText", "Покупки из чеков|Purchases of receipts", "Пока есть неразобранные покупки|While there are purchases to sort out", on, "STO.reminders.receipts"),
      setting("Cart", "Заканчивается|Running out", "Пока что-то заканчивается|While something is running out", true, "STO.reminders.low", "Низкая важность|Low importance"),
      setting("PackageSearch", "Проверить, осталось ли|Check what is left", "Когда давно не покупали|When it was not bought for a while", on, "STO.reminders.check", "Низкая важность|Low importance"),
    );
  const form = (name, ...content) =>
    sheet("STO.reminders", name, ...content, ghost("Закрыть|Close", "STO.reminders"));
  const importance = (on = 1) =>
    h("reminder.question", t("Важность|Importance"), t("Низкая/Обычная/Высокая|Low/Normal/High").split("/"), on);
  p("", title, () => list());
  p("off", title, () => list(false));
  p("expiry", title, () =>
    form(
      "Срок годности|Good until",
      h("reminder.days", t("За сколько дней до срока|How many days before the date"), t("В день срока/1 день/2 дня/3 дня|On the day/1 day/2 days/3 days").split("/"), 1, ""),
      importance(),
    ),
  );
  p("receipts", title, () =>
    form(
      "Покупки из чеков|Purchases of receipts",
      note("Приходит, пока я не знаю, что за товар в чеке. Ответьте, и напоминание уйдёт само.|It comes while I do not know what a receipt has. Answer, and it leaves by itself."),
      importance(),
    ),
  );
  p("low", title, () =>
    form(
      "Заканчивается|Running out",
      note("Приходит, пока чего-то осталось столько, сколько пора докупать. Пополните запас, и напоминание уйдёт само.|It comes while there is something it is time to buy again. Buy more, and it leaves by itself."),
      importance(0),
    ),
  );
  p("check", title, () =>
    form(
      "Проверить, осталось ли|Check what is left",
      note("Приходит, когда обычное время между покупками прошло, а нового на складе нет. Ответьте, и напоминание уйдёт само.|It comes when the usual time between purchases has passed and nothing new is in the storage. Answer, and it leaves by itself."),
      importance(0),
    ),
  );
});
