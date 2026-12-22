// Variants for step 11.2. One renderer draws every combination of the three choices.
const q = new URLSearchParams(location.search);
document.documentElement.className =
  q.get("theme") === "dark" ? "dark" : "light";
const glyph = (d) =>
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  d +
  "</svg>";
const Search = glyph('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  Filters = glyph(
    '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
  ),
  Plus = glyph('<path d="M12 5v14M5 12h14"/>');
const avatar = (n) =>
  '<img alt="" src="../../../web/public/avatars/avatar_0' + n + '.svg">';
const icon = (html, label, cls = "") =>
  `<button class="${cls}" aria-label="${label}">${html}</button>`;
const button = (text, variant = "primary") =>
  `<button class="${variant}">${text}</button>`;
const bar = ({ title, sub, tabs, on = 0, tools, back, me, hero }) =>
  `<header class="vb ${back ? "nested" : ""}"><div>${back ? icon(art.ArrowLeft, "Назад") : ""}<hgroup><h1>${title}</h1>${sub ? `<small>${sub}</small>` : ""}</hgroup>${
    tools
      ? icon(Search, "Поиск", "narrow") +
        icon(Filters, "Фильтры", "narrow") +
        `<span class="wide search">${Search}Поиск в списке</span><button class="wide">${Filters}Фильтры</button><button class="wide add">${Plus}Добавить</button>`
      : ""
  }${me ? icon(avatar(3), "Профиль", "avatar") : icon(art.X, "Закрыть")}</div>${
    tabs
      ? "<nav>" +
        tabs
          .map(
            ([name, n], i) =>
              `<button class="${i === on ? "on" : ""}">${name}${n === undefined ? "" : `<i>${n}</i>`}</button>`,
          )
          .join("") +
        "</nav>"
      : ""
  }${hero ?? ""}</header>`;
const items = (rows) =>
  '<div class="v-list">' +
  rows
    .map(
      ([i, name, detail, tone = ""]) =>
        `<button class="item ${tone}"><i>${art[i]}</i><span>${name}<small>${detail}</small></span>${art.ChevronRight}</button>`,
    )
    .join("") +
  "</div>";
const lead = (image, kicker, title, detail, moment = false) =>
  `<section class="lead ${moment ? "moment" : ""}"><figure>${drawScene(image)}</figure>${kicker ? `<span class="kicker">${kicker}</span>` : ""}<h2>${title}</h2><p>${detail}</p></section>`;
const score = (n) =>
  n
    ? `--score:var(--rating-${n});--score-soft:var(--rating-${n}-container);--score-text:var(--on-rating-${n}-container)`
    : "";
const films = [
  ["Шарада", "Фильм · 1963 · детектив", "Смотрим", "8,5", 9],
  ["Призрак оперы", "Фильм · 1925 · ужасы", "Пауза", "6,5", 7],
  ["Объезд", "Фильм · 1945 · нуар", "Хотим", "—", 0],
  ["Магазинчик ужасов", "Фильм · 1960 · комедия", "Хотим", "—", 0],
  ["Генерал", "Фильм · 1926 · комедия", "Посмотрели", "9,5", 10],
  ["Его девушка Пятница", "Фильм · 1940 · комедия", "Посмотрели", "3,5", 4],
  [
    "План 9 из открытого космоса",
    "Фильм · 1957 · фантастика",
    "Посмотрели",
    "5,0",
    5,
  ],
];
const week = [["Сегодня"], ["Программы"], ["Календарь"], ["Статистика"]];
const screens = {
  W2: [
    "watchlist",
    {
      title: "Кино по пятницам",
      sub: "3 участника",
      tools: true,
      tabs: [
        ["Все", 7],
        ["Хотим", 2],
        ["Смотрим", 1],
        ["Пауза", 1],
        ["Посмотрели", 3],
      ],
    },
    () =>
      `<div class="v-split"><div class="v-list">${films
        .map(
          ([name, detail, status, rate, n], i) =>
            `<div class="film ${i === 0 && innerWidth >= 960 ? "open" : ""}" style="${score(n)}"><img alt="" src="../poster.svg"><span><b>${name}</b><small>${detail}</small><small class="status">${status}</small></span><strong>${rate}</strong></div>`,
        )
        .join(
          "",
        )}</div><div class="v-panel"><img alt="" src="../poster.svg"><div><h2>Шарада</h2><small>Фильм · 1963 · детектив, комедия</small></div><div class="pick">${["Хотим", "Смотрим", "Пауза", "Посмотрели"].map((s, i) => `<button class="${i === 1 ? "on" : ""}">${s}</button>`).join("")}</div><div>${[
        [3, "Вы", 8],
        [4, "@lena_k", 9],
      ]
        .map(
          ([a, name, n]) =>
            `<div class="who" style="${score(n)}">${avatar(a)}${name}<b>${n}</b></div>`,
        )
        .join("")}</div></div></div><button class="fab">${Plus}Добавить</button>`,
  ],
  "TRAIN.today": [
    "workouts",
    { title: "Тренировки", tabs: week },
    () =>
      lead(
        "Lift",
        "Сегодня · 14 июня",
        "Силовая",
        "Неделя 3 · День A · 10 подходов",
      ) +
      button("Начать") +
      items([["ListChecks", "Зарядка", "5 или 12 минут"]]),
  ],
  T5: [
    "workouts",
    { title: "Силовая · День A", back: true },
    () =>
      `<div class="goal"><b>6 / 10</b><div><i></i></div><span>Для зачёта нужно 7 подходов</span></div><div class="set-card"><div><h2>Приседания</h2><small>Держите спину прямо</small></div><div class="sets">${[1, 2, 3].map((n) => `<button class="${n < 3 ? "on" : ""}"><i>${n < 3 ? art.Check : ""}</i><b>Подход ${n}</b><span>10 × 12 кг</span></button>`).join("")}</div></div>` +
      items([["Timer", "Планка", "2 × 00:45"]]) +
      button("Завершить", "soft"),
  ],
  "Z.weight": [
    "health",
    { title: "Здоровье" },
    () =>
      lead("Balance", "Сегодня", "72,4 кг", "До цели осталось 2,4 кг") +
      DS.field("w", "Вес, кг", 6).replace("<input", '<input value="72,4"') +
      button("Записать вес") +
      items([
        ["Target", "Цель", "70 кг"],
        ["Clock", "История", "−1,2 кг за месяц"],
      ]),
  ],
  "PWA.install": [
    "",
    { title: "Установка", back: true },
    () =>
      lead(
        "Device",
        "",
        "LifeBase на главном экране",
        "Открывается сразу и работает без сети.",
        true,
      ) +
      `<div class="v-buttons">${button("Установить") + button("Не сейчас", "soft")}</div>`,
  ],
  "TRAIN.result": [
    "workouts",
    { title: "Итог занятия" },
    () =>
      lead(
        "Trophy",
        "14 июня",
        "Засчитано",
        "7 из 10 подходов. В среду день B.",
        true,
      ) +
      `<div class="v-buttons">${button("Готово") + button("Открыть заново", "soft")}</div>`,
  ],
  H1: [
    "",
    { title: "Сегодня", me: true },
    () =>
      items([
        ["Dumbbell", "Силовая", "Неделя 3 · День A", "workouts"],
        ["Scale", "Вес", "Сегодня ещё не записан", "health"],
        ["Clapperboard", "Шарада", "Продолжим просмотр?", "watchlist"],
      ]),
  ],
  "H1.task": [
    "workouts",
    {
      title: "Сегодня",
      me: true,
      hero: '<div class="vb-hero"><span>Сила · Неделя 3</span><h2>Спина и плечи</h2><p>5 упражнений · 15 подходов</p><button>Начать</button></div>',
    },
    () =>
      items([
        ["Clapperboard", "Шарада", "Продолжим просмотр?", "watchlist"],
        ["Scale", "Вес", "Сегодня ещё не записан", "health"],
      ]),
  ],
  "H1.compact": [
    "",
    { title: "Сегодня", me: true },
    () =>
      items([
        ["Clapperboard", "Шарада", "Продолжим просмотр?", "watchlist"],
        ["Scale", "Вес", "Сегодня ещё не записан", "health"],
        ["Star", "Оценить просмотренное", "3 фильма без оценки", "watchlist"],
        ["Mail", "Приглашение", "Вечер кино", "watchlist"],
      ]),
  ],
  "H1.quiet": [
    "",
    { title: "Сегодня", me: true },
    () => lead("CircleCheck", "", "На сегодня всё", "Завтра зарядка.", true),
  ],
  "PROFILE.root": [
    "",
    { title: "Профиль" },
    () =>
      items([
        ["UserRound", "Личные данные", "Имя, никнейм, аватар"],
        ["Sun", "Оформление", "Язык и тема"],
        ["Settings", "Аккаунт", "Выход и удаление"],
      ]),
  ],
};
const id = Object.hasOwn(screens, q.get("screen")) ? q.get("screen") : "W2",
  [tone, head, body] = screens[id];
const pick = (key) => (/^[abc]$/.test(q.get(key)) ? q.get(key) : "a");
// "d" is the decision: the section's colour, white on screens without a section.
const barKind =
  q.get("bar") === "d" ? (tone ? "b" : "a") : pick("bar");
const full = ["T5"].includes(id);
const current = { H1: "primary", "PROFILE.root": "profile", "PWA.install": "profile" };
document.title = "LifeBase · " + id;
document.body.innerHTML = `<div class="v ${tone}" data-style="${pick("style")}" data-bar="${barKind}" data-art="${pick("art")}">${
  full || innerWidth < 960
    ? ""
    : DS.home("journey.rail", id.startsWith("H1") ? "primary" : tone || current[id])
}<div class="v-main">${bar(head)}<div class="v-page ${id === "W2" ? "full" : ""}">${body()}</div></div></div>`;
