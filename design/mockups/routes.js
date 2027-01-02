const $ = (s) => document.querySelector(s);
screens["TRAIN.result"] = [19, "Итог тренировки"];
screens["PROG.confirm"] = [20, "Выйти без сохранения?"];
const samples = {
  W2: [0, "BLineOkS4Light"],
  H1: [2, "BH1Light"],
  A1: [3, "BLineOkS1Light"],
  T5: [4, "BT5Light"],
  "TRAIN.result": [5, "BLineOkS2Light"],
  "TRAIN.timer": [6, "BTimers"],
};
Object.assign(screens, {
  "C1.empty": [14, "Все доступны"],
  "C1.all": [14, "Все включены"],
  "SEC.schedule": [14, "Расписание"],
  "SEC.movies": [14, "Первый киносписок"],
  "SEC.health": [14, "Вес и цель"],
  "SEC.saved": [14, "Здоровье включено"],
  "SEC.resume": [14, "Настройка прервана"],
  "SEC.off": [14, "Отключено"],
  "SEC.error": [14, "Ошибка включения"],
  "SEC.offline": [14, "Без сети"],
  "SEC.loading": [14, "Загрузка"],
  "SEC.movieOff": [14, "Отключить киносписки"],
  "SEC.healthOff": [14, "Отключить здоровье"],
  "SEC.invalid": [14, "Ошибка ввода"],
  "SEC.retry": [14, "Ошибка сохранения"],
  "SEC.pending": [14, "Сохранение"],
  "SEC.disableError": [14, "Ошибка отключения"],
});
const graph = {
  H2: "W3 Открыть запись",
  A1: "H1 Войти|ON.start Первый вход|A4 Продолжить приглашение|AUTH.privacy Документ|AUTH.terms Документ",
  A4: "A1 Требуется вход|W2 Принять приглашение",
  "ON.start": "ON.name Начать",
  "ON.name": "ON.theme Продолжить",
  "ON.theme": "ON.sections Продолжить",
  "ON.sections": "H1 Готово или пропустить|A4 Вернуться к приглашению",
  H1: "C1 Разделы|PROFILE.root Аватар|W2 Подборка «Смотрим»|SEC.setup Настроить занятия|SEC.movies Настроить киносписки|SEC.health Настроить здоровье|T5 Начать тренировку|TRAIN.practice Начать практику|Z.weight Записать вес|A4 Приглашение|H2 События",
  C1: "H1 Главная|PROFILE.root Аватар|SEC.setup Включить тренировки|SEC.disable Отключить|W1 Нет списков или несколько|W2 Единственный список|TRAIN.today Тренировки|Z.weight Здоровье",

  "PROFILE.root":
    "PROFILE.avatar Аватар|PROFILE.data Личные данные|PROFILE.ui Тема, язык и часовой пояс|A1 Выйти|PROFILE.account Управление|PROFILE.about Справка|PROFILE.reminders Напоминания|PROFILE.assistants Нейросеть|PROFILE.friends Друзья|PROFILE.feedback Ошибка или идея|P11 Пригласить|C1 Только на компьютере",
  "PROFILE.assistants": "PROFILE.connect Нейросеть пришла по адресу",
  "PROFILE.connect": "PROFILE.assistants Подключена",
  "PROFILE.friends": "P11 Человека нет в LifeBase|H1 Запрос у другого участника",
  "PROFILE.reminders": "H1 Порядок и состав напоминаний|C1 Нет разделов",
  "PROFILE.account": "A1 Удаление и выход",
  "PROFILE.data": "PROFILE.avatar Выбрать фото",

  W1:
    "W2 Выбрать список|SHARE.list Создать",
  W2: "W3 Открыть фильм|TITLE.add Добавить|WL.filters Настроить выдачу|SHARE.list Настройки",
  W3:
    "TITLE.edit Изменить|TITLE.delete Удалить",
  "TITLE.add":
    "W2 Добавлено|W3 Уже в списке",
  "TITLE.edit": "W3 Сохранено",
  "TITLE.delete": "W2 Подтвердить",
  "SHARE.list":
    "W2 Создано|SHARE.people Меню участника|SHARE.invite Пригласить|SHARE.labels Метки|SHARE.leave Покинуть",
  "SHARE.invite": "A4 У получателя ссылки|H1 У приглашённого участника",
  "SHARE.leave": "W1 Подтвердить выход",
  "TRAIN.today":
    "T5 Начать|TRAIN.practice Зарядка|Z.weight Перед занятием|PROG.list Вкладка «Программы»|CAL.day Вкладка «Календарь»|CAL.stats Вкладка «Статистика»|PROG.ai После перерыва",
  T5: "TRAIN.timer Запустить таймер|TRAIN.result Завершить|TRAIN.today Свернуть",
  "TRAIN.practice":
    "TRAIN.today Завершить",
  "TRAIN.result": "TRAIN.today К текущему дню",
  "PROG.list":
    "PROG.new Добавить|PROG.card Открыть|PROG.archive Развернуть архив|HOME.order Порядок тренировок",
  "PROG.new":
    "PROG.ai С нейросетью|PROG.practice С нуля|PROG.card Просмотр → дни",
  "PROG.ai":
    "PROG.new Просмотр новой программы|PROG.card Обновить программу",
  "PROG.practice":
    "PROG.card Сохранить",
  "PROG.card":
    "PROG.edit Изменить|PROG.ai Обновить с нейросетью|PROG.archive Архивировать|CAL.stats Статистика",
  "PROG.edit": "PROG.confirm Выйти с изменениями|PROG.card Сохранить",
  "PROG.confirm": "PROG.edit Остаться · сохранить ввод",
  "PROG.archive": "PROG.list Восстановить",
  "CAL.day":
    "CAL.bulk Отметить период|TRAIN.result Открыть запись",
  "Z.weight":
    "Z.goal Изменить цель|Z.history.edit Изменить запись|T5 Продолжить к тренировке",
  "EXP.overview": "EXP.upload Загрузить выписку|EXP.sort Ответить на вопросы|EXP.add Добавить чек или трату|EXP.ai Чеки через нейросеть|EXP.list Операции|EXP.shops Магазины|EXP.goods Товары|EXP.settings Настройка",
  "EXP.list": "EXP.item Открыть операцию",
  "EXP.item": "EXP.shop Все покупки в магазине",
  "EXP.shops": "EXP.shop Открыть магазин",
  "EXP.shop": "EXP.good Открыть товар|EXP.item Открыть покупку|EXP.add Добавить чек",
  "EXP.goods": "EXP.good Открыть товар|EXP.add Чеков ещё нет",
  "EXP.good": "EXP.goods Объединить",
  "EXP.add": "EXP.item Посмотреть покупку|EXP.ai Другой чек|EXP.overview Сохранить",
  "EXP.ai": "EXP.sort Есть вопросы|EXP.overview К обзору",
  "EXP.settings": "EXP.categories Категории|EXP.rules Ответы|EXP.reminders Напоминания|EXP.upload Выписки и банки",
  "EXP.categories": "EXP.settings Назад",
  "EXP.rules": "EXP.settings Назад",
  "EXP.reminders": "EXP.settings Назад",
  "EXP.upload": "EXP.result Файл прочитан|EXP.failed Файл не прочитан|EXP.bank Моего банка нет",
  "EXP.result": "EXP.sort Есть вопросы|EXP.overview К обзору|EXP.fix Исправить через нейросеть|EXP.add Записать вручную",
  "EXP.fix": "EXP.result Добавить",
  "EXP.failed": "EXP.upload Другой файл или банк",
  "EXP.sort": "EXP.overview Всё разобрано или позже",
  "EXP.bank": "EXP.result Сохранить банк",
  "STO.overview": "STO.receipts Разобрать чеки|STO.stock Запасы|STO.buy Купить|STO.menu Кухня|STO.scan Сканировать штрихкоды|STO.new Вписать вручную|STO.item Открыть товар|STO.settings Настройки",
  "STO.stock": "STO.item Открыть товар|STO.new Не нашлось, добавить",
  "STO.item": "STO.minimum Достаточно дома|STO.scan Связать штрихкод|STO.stock Записать",
  "STO.new": "STO.overview Сохранить",
  "STO.minimum": "STO.item Сохранить",
  "STO.buy": "STO.shop Режим покупки|STO.item Открыть товар|EXP.add Добавить чек|STO.menu Список пуст, открыть меню",
  "STO.shop": "STO.buy Вернуться к списку|EXP.add Добавить чек",
  "STO.scan": "STO.overview Добавить|EXP.add Это QR-код чека",
  "STO.receipts": "STO.overview Всё верно|EXP.add Добавить чек",
  "STO.menu": "STO.recipe Открыть рецепт|STO.recipes Что приготовить|STO.item Съесть первым|STO.ai Рецептов ещё нет",
  "STO.recipes": "STO.recipe Открыть рецепт|STO.ai Спросить нейросеть",
  "STO.recipe": "STO.menu Добавить в меню",
  "STO.ai": "STO.recipes Сохранить рецепты",
  "STO.settings": "STO.categories Категории|STO.rules Что запомнено|STO.receipts Чеки|STO.reminders Напоминания|STO.join Пригласить",
  "STO.categories": "STO.settings Назад",
  "STO.rules": "STO.settings Назад",
  "STO.reminders": "STO.settings Назад",
  "STO.join": "STO.overview Присоединиться",
  "PWA.lost.unknown": "H1 На «Сегодня»",
};
graph.C1 +=
  "|C1.empty Нет включённых|C1.all Все включены|SEC.movies Включить киносписки|SEC.health Включить здоровье|SEC.movieOff Отключить киносписки|SEC.healthOff Отключить здоровье|SEC.error Ошибка|SEC.loading Загрузка|SEC.offline Без сети";
Object.assign(graph, {
  "C1.empty": "SEC.setup Тренировки|SEC.movies Киносписки|SEC.health Здоровье",
  "C1.all": "SEC.disable Тренировки|SEC.movieOff Киносписки|SEC.healthOff Здоровье",
  "SEC.setup": "SEC.schedule Выбрать занятие|SEC.resume Закрыть",
  "SEC.schedule": "PROG.list Сохранить|SEC.resume Закрыть",
  "SEC.movies": "W2 Создать|SEC.resume Закрыть",
  "SEC.health":
    "Z.weight Сохранить или пропустить|SEC.invalid Ошибка ввода|SEC.pending Сохранение|SEC.retry Сбой|SEC.resume Закрыть",
  "SEC.saved": "T5 Начать",
  "SEC.disable": "SEC.off Подтвердить|C1 Отмена|SEC.disableError Ошибка",
  "SEC.disableError": "SEC.off Повторить|C1 Отмена",
  "SEC.off": "TRAIN.today Снова включить",
  "SEC.resume": "SEC.setup Продолжить|H1 Вернуться",
  "SEC.error": "SEC.health Повторить",
  "SEC.offline": "C1 Подключиться",
  "SEC.loading": "C1 Загрузилось",
  "SEC.movieOff": "C1 Отмена|C1.empty Отключить последний раздел",
  "SEC.healthOff": "C1 Отмена или отключение",
  "SEC.invalid": "SEC.health Исправить",
  "SEC.retry": "SEC.pending Повторить",
  "SEC.pending": "Z.weight Сохранено",
});
const edges = Object.entries(graph).flatMap(([from, line]) =>
  line
    .split("|")
    .map((s) => [from, s.split(" ")[0], s.slice(s.indexOf(" ") + 1)]),
);
const starts = {
  Сегодня: "H1",
  Вход: "A1",
  "Первый запуск": "ON.start",
  Приглашение: "A4",
  Разделы: "C1",
  Профиль: "PROFILE.root",
  Кино: "W2",
  Тренировки: "TRAIN.today",
  Программы: "PROG.list",
  Календарь: "CAL.day",
  Здоровье: "Z.weight",
  Траты: "EXP.overview",
  "Дом и кухня": "STO.overview",
  "Личные дела": "PER.home",
  "План дня": "PLAN.day",
  "Нет страницы": "PWA.lost.unknown",
};
const parents = {
  "HOME.order": "PROG.list",
  W3: "W2",
  "ON.theme": "ON.name",
  "ON.sections": "ON.theme",
  "PROFILE.avatar": "PROFILE.data",
  "Z.goal": "Z.weight",
  "Z.history.edit": "Z.weight",
  "TRAIN.timer": "T5",
  "TITLE.edit": "W3",
  "TITLE.delete": "W3",
  "TITLE.add": "W2",
  "WL.filters": "W2",
  "CAL.bulk": "CAL.day",
  "PROG.ai": "PROG.new",
  "PROG.confirm": "PROG.edit",
};
const hints = {
  C1: "Без закрепления. ⋯ открывает подтверждение отключения.",
  W1: "Карточки списков с участниками и разбивкой по статусу. На корне раздела есть только ×.",
  W2: (route) =>
    '<a href="9.9.html?route=' +
    route +
    '#1">Пустой W2 ↗</a> · Один список открывается сразу, без кнопки «Назад». При нескольких списках «Назад» ведёт к W1.',
  W3: "Телефон — отдельный экран. Компьютер — панель рядом со списком. Оценка ставится прямо здесь.",
  H1: "Телефон — две кнопки внизу. Компьютер — разделы слева, без закрепления.",
  A4: "Внешняя ссылка сохраняется при входе. Новый участник сначала проходит настройку.",
  T5: "Полный экран. Отмена завершения оставляет занятие открытым.",
  "PROG.edit":
    "Полный экран. При несохранённых изменениях выход требует подтверждения.",
  "PROG.confirm":
    "Остаться — сохранить ввод. Выйти — сбросить изменения. Авточерновика нет.",
};
const tone = (id) =>
  ({
    16: "#ae1120",
    17: "#ae1120",
    18: "#ae1120",
    19: "#254ddc",
    20: "#254ddc",
    21: "#254ddc",
    22: "#00777d",
    26: "#6a2bb3",
    27: "#b04a00",
  })[screens[id][0]] || "#416614";
const link = (path, text, cls = "") =>
  '<a class="' + cls + '" href="#' + path.join("~") + '">' + text + "</a>";
const current = {
  W1: 0,
  W2: 6,
  W3: 19,
  "WL.filters": 25,
  "TITLE.delete": 32,
  "PROFILE.root": 0,
  "PROFILE.data": 13,
  "PROFILE.avatar": 27,
  "PROFILE.ui": 36,
  P11: 47,
  "PROFILE.account": 56,
  "PROFILE.about": 63,
  "PROFILE.feedback": 66,
  "PROFILE.reminders": 75,
  "PROFILE.assistants": 88,
  "PROFILE.connect": 107,
  "PROFILE.friends": 115,

  C1: 0,
  "C1.empty": 1,
  "C1.all": 2,
  "SEC.setup": 3,
  "SEC.schedule": 4,
  "SEC.movies": 5,
  "SEC.health": 6,
  "SEC.saved": 7,
  "SEC.resume": 8,
  "SEC.disable": 9,
  "SEC.off": 10,
  "SEC.error": 11,
  "SEC.offline": 12,
  "SEC.loading": 13,
  "SEC.movieOff": 14,
  "SEC.healthOff": 15,
  "SEC.invalid": 16,
  "SEC.retry": 17,
  "SEC.pending": 18,
  "SEC.disableError": 19,
  H1: 0,
  H2: 14,
  "HOME.order": 15,
  A1: 0,
  "AUTH.privacy": 2,
  "AUTH.terms": 3,
  A4: 10,
  "ON.start": 0,
  "ON.name": 1,
  "ON.theme": 9,
  "ON.sections": 11,
};
journeys.forEach(({ id }, i) => {
  if (id in screens) current[id] = i;
});
const board = (id) =>
  id in current
    ? (screens[id][0] >= 17
        ? "journey"
        : screens[id][0] === 16
          ? "movies"
          : screens[id][0] === 15
            ? "profile"
            : screens[id][0] === 14
              ? "sections"
              : screens[id][0] === 13
                ? "today"
                : screens[id][0] === 12
                  ? "onboarding"
                  : "welcome") +
      ".html#" +
      id
    : "9.9.html?route=" + location.hash.slice(1) + "#" + samples[id][0];
const select = $("select");
const categories = [
  "Обзор",
  "Дизайн-система",
  "Начало работы",
  "Начало работы",
  "Основные экраны",
  "Основные экраны",
  "Основные экраны",
  "Фильмы",
  "Фильмы",
  "Фильмы",
  "Тренировки",
  "Тренировки",
  "Тренировки",
  "Здоровье",
  "Системные сценарии",
  "Системные сценарии",
  "Системные сценарии",
  "Траты",
  "Дом и кухня",
  "Друзья",
  "Личные дела",
  "План дня",
];
for (const name of new Set(categories)) {
  const group = document.createElement("optgroup");
  group.label = name;
  for (const [id, [step, title]] of Object.entries(screens))
    if (categories[step - 9] === name)
      group.append(new Option(id + " · " + title, id));
  if (group.children.length) select.append(group);
}
select.onchange = () => (location.hash = select.value);
function draw() {
  let path = location.hash.slice(1).split("~");
  if (!path.every((i) => Object.hasOwn(screens, i))) path = ["H1"];
  const id = path.at(-1),
    prev = path.at(-2),
    [step, name, url] = screens[id],
    sample =
      id in current
        ? [
            0,
            (step >= 17
              ? "journey"
              : step === 16
                ? "movies"
                : step === 15
                  ? "profile"
                  : step === 14
                    ? "sections"
                    : step === 13
                      ? "today"
                      : step === 12
                        ? "on"
                        : "auth") +
              ".html?state=" +
              current[id] +
              "&lang=ru&theme=light",
          ]
        : samples[id];
  $(".card").id = path.join("~");
  select.value = id;
  $("#board").href = sample ? board(id) : "9.9.html";
  $("nav").innerHTML = Object.entries(starts)
    .map(([n, k]) => link([k], n, k === id ? "active" : ""))
    .join("");
  $(".track").innerHTML =
    "Путь　" +
    path
      .slice(0, -1)
      .map((k, i) => link(path.slice(0, i + 1), screens[k][1]) + " → ")
      .join("") +
    "<b>" +
    name +
    "</b>";
  $(".track").scrollLeft = 99999;
  function node(k, label, p) {
    return link(
      p,
      '<i>▶</i><span style="--tone:' +
        tone(k) +
        '"><em>' +
        k +
        "</em>" +
        screens[k][1] +
        "<small>" +
        label +
        (k in current || samples[k] ? " · Макет" : "") +
        "</small></span>",
      "node",
    );
  }
  const forward = (k) =>
    path.includes(k) ? path.slice(0, path.lastIndexOf(k) + 1) : [...path, k];
  $(".left").innerHTML =
    edges
      .filter((e) => e[1] === id)
      .map(([k, , l]) => node(k, l, [k]))
      .join("") || '<div class="node">Запуск приложения</div>';
  $(".right").innerHTML =
    edges
      .filter((e) => e[0] === id)
      .map(([, k, l]) =>
        node(k, l, k === "A4" && id === "SHARE.invite" ? [k] : forward(k)),
      )
      .join("") || '<div class="node">↩ Вернуться после действия</div>';
  const timer = id === "TRAIN.timer",
    scale = timer ? 0.16 : 0.39;
  const preview = sample
    ? '<a class="preview" aria-label="Открыть макет" href="' +
      board(id) +
      '" style="width:' +
      (timer ? 256 : 152) +
      "px;height:" +
      (timer ? 176 : 329) +
      'px"><iframe tabindex="-1" title="' +
      name +
      '" src="frames/' +
      sample[1] +
      (id in current ? "" : ".html") +
      '" width="' +
      (timer ? 1600 : 390) +
      '" height="' +
      (timer ? 1100 : 844) +
      '" style="transform:scale(' +
      scale +
      ')"></iframe></a>'
    : '<div class="stub"><svg width="54" height="60" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="48" height="36" rx="4"/><path d="M4 16H50M27 42V51M14 51H40"/></svg>Макета пока нет</div>';
  const desktop = id in current ? sample[1] : { W2: "BDeskW2Light" }[id];
  const card = $(".card");
  card.style.setProperty("--tone", tone(id));
  card.innerHTML =
    "<i>▶</i><em>" +
    id +
    "</em><h1>" +
    name +
    "</h1><small>" +
    (url ? "/" + url : id === "H1" ? "/" : "") +
    "</small>" +
    preview +
    '<div class="actions">' +
    (sample
      ? '<a class="primary" href="' + board(id) + '">Открыть макет ↗</a>'
      : "") +
    '<a class="light" href="9.' +
    step +
    ".html#" +
    id +
    '">Заметки</a></div>' +
    (id === "W2" ? hints.W2(path.join("~")) : hints[id] || "");
  if (desktop) {
    const switcher = document.createElement("button");
    switcher.className = "light";
    switcher.textContent = "Показать компьютер";
    let wide = false;
    switcher.onclick = () => {
      wide = !wide;
      const box = $(".preview"),
        frame = box.firstChild;
      const width = wide ? Math.min(card.clientWidth - 38, 360) : 152;
      frame.width = wide ? 1280 : 390;
      frame.height = wide ? 800 : 844;
      frame.src =
        "frames/" +
        (wide ? desktop : sample[1]) +
        (id in current ? "" : ".html");
      frame.style.transform = "scale(" + width / frame.width + ")";
      box.style.width = width + "px";
      box.style.height = (width * frame.height) / frame.width + "px";
      switcher.textContent = wide ? "Показать телефон" : "Показать компьютер";
    };
    $(".actions").append(switcher);
  }
  const back =
    (id === "PROFILE.avatar" && prev === "PROFILE.root"
      ? prev
      : parents[id]) || (id === "W2" && prev !== "W1" ? null : prev);
  const returnPath = (k) =>
    path.includes(k) ? forward(k) : [...path.slice(0, -1), k];
  const entryIndex = path
    .slice(0, -1)
    .findLastIndex((k) => ["H1", "C1"].includes(k));
  const beforeWeight =
    step === 22
      ? path.slice(0, -1).findLastIndex((k) => k === "TRAIN.today")
      : -1;
  const origin =
    path[Math.max(entryIndex, beforeWeight)] || (step === 14 ? "C1" : "H1");
  // The main screens of a section have only ×, the nested ones only "Back".
  const root =
    ["TRAIN.today", "PROG.list", "CAL.day", "CAL.stats", "W1", "Z.weight"].includes(id) ||
    (id === "W2" && prev !== "W1") ||
    id.startsWith("SEC.");
  let actions = [];
  if (id === "A1" && ["PROFILE.root", "PROFILE.account"].includes(prev))
    actions.push(link(["A1"], "Остаться на приветствии"));
  else if (id === "H1") actions.push(link(["C1"], "Перейти в разделы"));
  else if (
    ["T5", "TRAIN.practice", "TRAIN.result"].includes(id) &&
    path.includes("H1")
  )
    actions.push(link(forward("H1"), "Вернуться на главную"));
  else if (id === "PROG.edit")
    actions.push(link(forward("PROG.confirm"), "← Назад с изменениями"));
  else if (id === "PROG.confirm")
    actions.push(
      link(
        path.length >= 3 ? path.slice(0, -2) : ["PROG.card"],
        "Выйти без сохранения",
      ),
    );
  else if (back && !root)
    actions.push(link(returnPath(back), "← Назад · " + screens[back][1]));
  if (root && step >= 14 && step <= 22)
    actions.push(
      link(
        path.includes(origin) ? forward(origin) : [origin],
        "× Закрыть раздел · " + screens[origin][1] + " (" + origin + ")",
      ),
    );
  $(".panel").innerHTML =
    '<h2>Возврат</h2><div class="row">' +
    actions.join("") +
    link([id], "Открыть без истории") +
    '</div><p class="sub">N6 · На экране один выход. × стоит на главных экранах раздела и возвращает к точке входа, без неё — на H1. Назад поднимает на уровень вложенный экран. Отмена в диалоге закрывает верхний слой и возвращает фокус к вызвавшей кнопке.</p>';
}
onhashchange = draw;
draw();
