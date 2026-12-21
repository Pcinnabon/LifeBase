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
  "SEC.wait": [14, "Ожидание приглашения"],
  "SEC.health": [14, "Вес и цель"],
  "SEC.weight": [14, "Вес перед занятием"],
  "SEC.saved": [14, "Здоровье включено"],
  "SEC.resume": [14, "Настройка прервана"],
  "SEC.skip": [14, "После пропуска"],
  "SEC.off": [14, "Отключено"],
  "SEC.restore": [14, "Возврат с данными"],
  "SEC.error": [14, "Ошибка включения"],
  "SEC.offline": [14, "Без сети"],
  "SEC.loading": [14, "Загрузка"],
  "SEC.movieOff": [14, "Отключить фильмы"],
  "SEC.healthOff": [14, "Отключить здоровье"],
  "SEC.invalid": [14, "Ошибка ввода"],
  "SEC.retry": [14, "Ошибка сохранения"],
  "SEC.pending": [14, "Сохранение"],
  "SEC.created": [14, "Список создан"],
  "SEC.ready": [14, "Занятие добавлено"],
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
  H1: "C1 Разделы|PROFILE.root Аватар|W2 Подборка «Смотрим»|TITLE.rate Оценить|SEC.setup Настроить занятия|SEC.movies Настроить фильмы|SEC.health Настроить здоровье|T5 Начать тренировку|TRAIN.practice Начать практику|Z.weight Записать вес|A4 Приглашение|H2 События",
  C1: "H1 Главная|PROFILE.root Аватар|SEC.setup Включить тренировки|SEC.disable Отключить|W1 Нет списков или несколько|W2 Единственный список|TRAIN.today Тренировки|Z.weight Здоровье",

  "PROFILE.root":
    "PROFILE.avatar Аватар|PROFILE.data Личные данные|PROFILE.ui Тема, язык и часовой пояс|A1 Выйти|PROFILE.account Управление|PROFILE.about Справка|P11 Пригласить|C1 Только на компьютере",
  "PROFILE.account": "A1 Удаление и выход",
  "PROFILE.data": "PROFILE.avatar Выбрать фото",

  W1: "W2 Выбрать список|SHARE.list Создать",
  W2: "W3 Открыть фильм|TITLE.add Добавить|WL.filters Настроить выдачу|TITLE.rate Быстрая оценка|SHARE.list Настройки",
  W3: "TITLE.edit Изменить|TITLE.rate Оценить|TITLE.delete Удалить",
  "TITLE.add": "W2 Добавлено",
  "TITLE.edit": "W3 Сохранено",
  "TITLE.delete": "W2 Подтвердить",
  "SHARE.list":
    "W2 Создано|SHARE.people Участники|SHARE.invite Пригласить|SHARE.labels Метки|SHARE.leave Покинуть",
  "SHARE.invite": "A4 У получателя ссылки",
  "SHARE.leave": "W1 Подтвердить выход",
  "TRAIN.today":
    "HOME.order Настройки тренировок · Очередность|T5 Начать|TRAIN.practice Выбрать версию|Z.weight Перед занятием|PROG.list Программы|CAL.day Календарь|CAL.stats Статистика",
  T5: "TRAIN.timer Запустить таймер|TRAIN.result Завершить|TRAIN.today Свернуть",
  "TRAIN.practice": "TRAIN.result Завершить|TRAIN.today Свернуть",
  "TRAIN.result": "TRAIN.today К текущему дню",
  "PROG.list": "PROG.new Добавить|PROG.card Открыть|PROG.archive Архив",
  "PROG.new":
    "PROG.practice Выбрать практику|PROG.edit С нуля|PROG.card Образец или файл → дни",
  "PROG.practice": "PROG.card Выбрать дни",
  "PROG.card": "PROG.edit Изменить|PROG.archive Архивировать",
  "PROG.edit": "PROG.confirm Выйти с изменениями|PROG.card Сохранить",
  "PROG.confirm": "PROG.edit Остаться · сохранить ввод",
  "PROG.archive": "PROG.list Восстановить",
  "CAL.day":
    "CAL.bulk Выбрать период|CAL.shift Сдвинуть план|T5 Открыть запись|CAL.stats Статистика",
  "CAL.stats": "PROG.card Выбрать программу",
  "Z.weight":
    "Z.goal Изменить цель|Z.history График|T5 Продолжить к тренировке",
  "PWA.install": "H1 Запустить",
  "PWA.update": "PWA.sync Проверить очередь",
  "PWA.sync": "T5 Продолжить занятие",
  "PWA.lost": "H1 На главную|A1 Войти снова",
};
graph.C1 +=
  "|C1.empty Нет включённых|C1.all Все включены|SEC.movies Включить фильмы|SEC.health Включить здоровье|SEC.movieOff Отключить фильмы|SEC.healthOff Отключить здоровье|SEC.error Ошибка|SEC.loading Загрузка|SEC.offline Без сети";
Object.assign(graph, {
  "C1.empty": "SEC.setup Тренировки|SEC.movies Фильмы|SEC.health Здоровье",
  "C1.all": "SEC.disable Тренировки|SEC.movieOff Фильмы|SEC.healthOff Здоровье",
  "SEC.setup":
    "SEC.schedule Выбрать занятие|SEC.skip Пропустить|SEC.resume Закрыть",
  "SEC.schedule": "SEC.ready Сохранить|SEC.skip Пропустить|SEC.resume Закрыть",
  "SEC.movies":
    "SEC.created Создать|SEC.wait Ждать или пропустить|SEC.resume Закрыть",
  "SEC.wait": "SEC.movies Создать список|A4 Приглашение",
  "SEC.created": "W2 Открыть список",
  "SEC.health":
    "Z.weight Сохранить или пропустить|SEC.invalid Ошибка ввода|SEC.pending Сохранение|SEC.retry Сбой|SEC.resume Закрыть",
  "SEC.weight": "SEC.saved Сохранить|T5 Пропустить",
  "SEC.saved": "T5 Начать",
  "SEC.disable": "SEC.off Подтвердить|C1 Отмена|SEC.disableError Ошибка",
  "SEC.disableError": "SEC.off Повторить|C1 Отмена",
  "SEC.off": "SEC.restore Снова включить",
  "SEC.restore": "TRAIN.today Открыть",
  "SEC.resume": "SEC.setup Продолжить|H1 Вернуться",
  "SEC.error": "SEC.health Повторить",
  "SEC.offline": "C1 Подключиться",
  "SEC.loading": "C1 Загрузилось",
  "SEC.ready": "TRAIN.today Перейти",
  "SEC.skip": "SEC.setup Добавить занятие",
  "SEC.movieOff": "C1 Отмена|C1.empty Отключить последний раздел",
  "SEC.healthOff": "C1 Отмена или отключение",
  "SEC.invalid": "SEC.health Исправить",
  "SEC.retry": "SEC.pending Повторить",
  "SEC.pending": "Z.weight Сохранено",
});
graph["TRAIN.today"] += "|SEC.weight Вес перед занятием";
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
  "Без сети": "PWA.sync",
  Установка: "PWA.install",
  Обновление: "PWA.update",
  "Потеря доступа": "PWA.lost",
};
const parents = {
  "HOME.order": "TRAIN.today",
  W3: "W2",
  "ON.theme": "ON.name",
  "ON.sections": "ON.theme",
  "PROFILE.avatar": "PROFILE.data",
  "Z.goal": "Z.weight",
  "Z.history": "Z.weight",
  "TRAIN.timer": "T5",
  "TITLE.edit": "W3",
  "TITLE.delete": "W3",
  "TITLE.add": "W2",
  "WL.filters": "W2",
  "CAL.bulk": "CAL.day",
  "CAL.shift": "CAL.day",
  "PROG.confirm": "PROG.edit",
};
const hints = {
  C1: "Без закрепления. ⋯ открывает подтверждение отключения.",
  W1: "Карточки списков с участниками и разбивкой по статусу. На корне раздела есть только ×.",
  W2: (route) =>
    '<a href="9.9.html?route=' +
    route +
    '#1">Пустой W2 ↗</a> · Один список открывается сразу, без кнопки «Назад». При нескольких списках «Назад» ведёт к W1.',
  W3: "Телефон — отдельный экран без нижней панели. Компьютер — панель справа. Назад сохраняет фильтры списка.",
  H1: "Телефон — две кнопки внизу. Компьютер — разделы слева, без закрепления.",
  A4: "Внешняя ссылка сохраняется при входе. Новый участник сначала проходит настройку.",
  T5: "Полный экран. Отмена завершения оставляет занятие открытым.",
  "PROG.edit":
    "Полный экран. При несохранённых изменениях выход требует подтверждения.",
  "PROG.confirm":
    "Остаться — сохранить ввод. Выйти — сбросить изменения. Авточерновика нет.",
  "TITLE.rate":
    "После оценки подсветка на полсекунды. Можно вернуться и исправить оценку.",
  "PWA.sync":
    "Без сети изменения ждут отправки. После подключения повторить синхронизацию.",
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
  })[screens[id][0]] || "#416614";
const link = (path, text, cls = "") =>
  '<a class="' + cls + '" href="#' + path.join("~") + '">' + text + "</a>";
const current = {
  W1: 0,
  W2: 6,
  W3: 18,
  "WL.filters": 24,
  "PROFILE.root": 0,
  "PROFILE.data": 9,
  "PROFILE.avatar": 22,
  "PROFILE.ui": 31,
  P11: 42,
  "PROFILE.account": 51,
  "PROFILE.about": 58,

  C1: 0,
  "C1.empty": 1,
  "C1.all": 2,
  "SEC.setup": 3,
  "SEC.schedule": 4,
  "SEC.movies": 5,
  "SEC.wait": 6,
  "SEC.health": 7,
  "SEC.weight": 8,
  "SEC.saved": 9,
  "SEC.resume": 10,
  "SEC.skip": 11,
  "SEC.disable": 12,
  "SEC.off": 13,
  "SEC.restore": 14,
  "SEC.error": 15,
  "SEC.offline": 16,
  "SEC.loading": 17,
  "SEC.movieOff": 18,
  "SEC.healthOff": 19,
  "SEC.invalid": 20,
  "SEC.retry": 21,
  "SEC.pending": 22,
  "SEC.created": 23,
  "SEC.ready": 24,
  "SEC.disableError": 25,
  H1: 0,
  H2: 15,
  "HOME.order": 16,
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
      : prev === "H1" && id === "TITLE.rate"
        ? "H1"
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
  else if (back && id !== "W1" && !(id === "W2" && prev !== "W1"))
    actions.push(link(returnPath(back), "← Назад · " + screens[back][1]));
  if (
    ((step === 14 && id.startsWith("SEC.")) ||
      id === "HOME.order" ||
      (step >= 16 && step <= 22)) &&
    ![
      "T5",
      "TRAIN.practice",
      "PROG.edit",
      "PROG.confirm",
      "TRAIN.timer",
    ].includes(id)
  )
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
    '</div><p class="sub">N6 · × возвращает к точке входа, без неё — на H1. Назад поднимает на уровень. Отмена в диалоге закрывает верхний слой и возвращает фокус к вызвавшей кнопке.</p>';
}
onhashchange = draw;
draw();
