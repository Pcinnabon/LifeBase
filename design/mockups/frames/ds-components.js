// Shared static mockup templates. IDs are stable links into the 9.10 component library.
// A tap fills the chosen option and slides the line under the open tab. Most taps here open
// another page, so the tap is remembered and played on whichever page comes next.
const OPTION =
  ":is(.group, .cin-status, .sc-days) button, .ds-choice, .ds-chip:not([aria-label]), .card";
const playPick = () => {
  const { kind, text, at, from, time } = JSON.parse(
    sessionStorage.getItem("ds-pick") || "{}",
  );
  if (!kind || Date.now() - time > 1500) return;
  const same = (el) => el.textContent.trim() === text;
  if (kind === "option") {
    const el = [...document.querySelectorAll(OPTION)].find(
      (el) =>
        same(el) && (el.ariaPressed === "true" || el.ariaChecked === "true"),
    );
    if (!el) return;
    el.style.setProperty("--at", at + "%");
    el.classList.add("filling");
  } else {
    const tabs = [...document.querySelectorAll(".hm-tab")];
    const now = tabs.findIndex((el) => el.ariaCurrent === "page");
    if (now < 0 || !tabs[from] || now === from) return;
    tabs[now].style.setProperty(
      "--from",
      tabs[from].offsetLeft - tabs[now].offsetLeft + "px",
    );
    tabs[now].classList.add("arriving");
    tabs[from].classList.add("leaving");
  }
};
document.addEventListener(
  "click",
  (event) => {
    if (new URLSearchParams(location.search).has("pick")) return;
    const option = event.target.closest(OPTION);
    const tab = event.target.closest(".hm-tab");
    if (!option && !tab) return;
    const box = (option || tab).getBoundingClientRect();
    sessionStorage.setItem(
      "ds-pick",
      JSON.stringify({
        kind: option ? "option" : "tab",
        text: option?.textContent.trim(),
        at: event.detail
          ? Math.round(((event.clientX - box.left) / box.width) * 100)
          : 50,
        from: [...document.querySelectorAll(".hm-tab")].findIndex(
          (el) => el.ariaCurrent === "page",
        ),
        time: Date.now(),
      }),
    );
    // A board may have nowhere to go: the bar still shows the move.
    if (tab)
      for (const el of document.querySelectorAll(".hm-tab"))
        el.ariaCurrent = el === tab ? "page" : "false";
    setTimeout(playPick);
  },
  true,
);
addEventListener("load", playPick);
const DS = {
  button: (
    id,
    text,
    variant = "icon",
    label = "",
    tone = "",
    pending = false,
  ) =>
    `<button data-ds="button.${pending ? "pending" : variant}" id="${id}" class="${variant}${tone ? " " + tone : ""}"${pending ? ' disabled aria-busy="true"' : ""} ${label ? 'aria-label="' + label + '"' : ""}>${text}</button>`,
  field: (id, label, max) =>
    `<label data-ds="input">${label}<input id="${id}" maxlength="${max}" autocomplete="off" aria-describedby="${id}Hint"></label>`,
  chip: (text, selected) =>
    '<button class="ds-chip" data-ds="chip.' +
    (selected ? "selected" : "default") +
    '" aria-pressed="' +
    selected +
    '">' +
    text +
    "</button>",
  option: (id, label, on, tick = true) =>
    `<button data-ds="choices.${on ? "selected" : "default"}" id="${id}" aria-pressed="${on}">${label}${on && tick ? '<i class="tick">' + art.Check + "</i>" : ""}</button>`,
  choice: (id, label, on, detail = "") =>
    `<button class="ds-choice" data-ds="choice.${on ? "selected" : "default"}" id="${id}" aria-pressed="${on}"><span>${label}${detail ? "<small>" + detail + "</small>" : ""}</span>${on ? '<i class="tick">' + art.Check + "</i>" : ""}</button>`,
  progress: (current, total = 3) =>
    '<div class="progress" data-ds="progress">' +
    Array.from(
      { length: total },
      (_, i) => '<b class="' + (i <= current ? "active" : "") + '"></b>',
    ).join("") +
    "</div>",
  card: (id, k, icon, title, detail, on, busy = false) =>
    `<div data-ds="card.${on ? "selected" : "default"}" role="checkbox" tabindex="${busy ? -1 : 0}" class="card" id="${id}" aria-checked="${on}" style="--accent:var(--${k});--tone:var(--${k});--ink:var(--on-${k});--tint:var(--${k}-container);--deep:var(--on-${k}-container)"><i>${icon}</i><div><b>${title}</b><p>${detail}</p></div><span class="box">${on ? art.Check : ""}</span></div>`,
  dialog: (title, description, primary, secondary) =>
    `<dialog data-ds="dialog" aria-labelledby="question"><h1 id="question" tabindex="-1" autofocus>${title}</h1><p>${description}</p>${primary}${secondary}</dialog>`,
  // Drawn inline so that the letters and the outline follow the theme of the board.
  brand: () =>
    '<strong data-ds="brand"><svg class="mark" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.85 1.93A18.9 18.9 0 0 1 22.3 18.3A1.7 1.7 0 0 1 21.45 19.77A18.9 18.9 0 0 1 2.55 19.77A1.7 1.7 0 0 1 1.7 18.3A18.9 18.9 0 0 1 11.15 1.93A1.7 1.7 0 0 1 12.85 1.93z" stroke-width="2.2"/><g transform="translate(5.96 7.46) scale(0.5)"><path d="M5 3.5V20h11a4.25 4.25 0 0 0 0-8.5h-5V3.5h4a4 4 0 0 1 0 8" stroke-width="3.4"/></g></svg>LifeBase</strong>',
  // The lights in the doorway come up in a new, uneven order on every visit.
  illustration: (theme) => {
    const order = [0.2, 0.45, 0.55, 0.85, 1, 1.2].sort(() => Math.random() - 0.5);
    return (
      '<figure data-ds="illustration">' +
      data[theme][0].replace(/--i:[\d.]+/g, () => "--i:" + order.pop()) +
      "</figure>"
    );
  },
  notice: (text) => '<aside data-ds="notice">' + text + "</aside>",
  link: (url, text) =>
    '<a data-ds="button.primary" class="primary" href="' +
    url +
    '">' +
    text +
    art.ArrowRight +
    "</a>",
};
DS.feature = (i, text, theme) =>
  '<li class="arrival-feature" data-ds="arrival.' +
  ["film", "sport", "weight"][i] +
  '"><i>' +
  data[theme][i + 1] +
  "</i>" +
  text +
  "</li>";
const library = {
  "button.primary": [
    2,
    "Основная",
    () => DS.button("primary", "Далее" + art.ArrowRight, "primary"),
  ],
  "button.soft": [
    2,
    "Вторичная",
    () => DS.button("secondary", "Выйти", "soft"),
  ],
  // The quiet way out of a dialog: text only, red when it throws changes away.
  "button.ghost": [2, "Отмена", () => DS.button("ghost", "Отмена", "ghost")],
  "button.icon": [
    6,
    "Действие без фона",
    () => DS.button("previous", art.ArrowLeft, "icon", "Назад"),
  ],
  "button.disabled": [
    2,
    "Недоступна",
    () =>
      DS.button("disabled", "Далее", "primary").replace(
        "<button",
        "<button disabled",
      ),
  ],
  "button.pending": [
    8,
    "Ожидание",
    () => DS.button("pending", "Сохраняем…", "primary", "", "", true),
  ],
  input: [
    2,
    "Поле с внутренней подписью",
    () =>
      DS.field("sample", "Имя", 100).replace("<input", '<input value="Alex"'),
  ],
  "input.invalid": [
    8,
    "Ошибка ввода",
    () =>
      DS.field("invalid", "Никнейм", 30).replace(
        "<input",
        '<input value="a!" aria-invalid="true"',
      ),
  ],
  "chip.default": [3, "Фильтр", () => DS.chip("Комедия", false)],
  "chip.selected": [3, "Выбранный фильтр", () => DS.chip("Комедия", true)],
  "choices.selected": [
    9,
    "Выбрано",
    () =>
      '<div class="group">' +
      DS.option("language", "Русский", true) +
      "</div>",
  ],
  "choices.default": [
    9,
    "Без выбора",
    () =>
      '<div class="group">' +
      DS.option("language2", "English", false) +
      "</div>",
  ],
  "choice.selected": [
    9,
    "Строка списка · выбрана",
    () =>
      '<div class="ds-choices">' +
      DS.choice("rowOn", "Русский", true) +
      "</div>",
  ],
  "choice.default": [
    9,
    "Строка списка",
    () =>
      '<div class="ds-choices">' + DS.choice("rowOff", "English", false) + "</div>",
  ],
  progress: [0, "Шаги настройки", () => DS.progress(1)],
  "card.selected": [
    10,
    "Раздел включён",
    () =>
      DS.card(
        "sample1",
        "watchlist",
        art.Clapperboard,
        "Киносписки",
        "Фильмы и сериалы",
        true,
      ),
  ],
  "card.default": [
    10,
    "Раздел выключен",
    () =>
      DS.card(
        "sample2",
        "workouts",
        art.Dumbbell,
        "Тренировки",
        "Программы и практики",
        false,
      ),
  ],
  dialog: [
    4,
    "Подтверждение",
    () =>
      DS.dialog(
        "Выйти из аккаунта?",
        "Черновик будет удалён.",
        DS.button("stay", "Остаться", "primary"),
        DS.button("leave", "Выйти", "soft"),
      )
        .replace("<dialog", "<dialog open")
        .replace(" autofocus", ""),
  ],
  brand: [0, "Логотип", () => "<header>" + DS.brand() + "</header>"],
  illustration: [
    7,
    "Вход и завершение",
    () => DS.illustration(document.documentElement.className || "light"),
  ],
  notice: [8, "Уведомление", () => DS.notice("Продолжаем с места остановки.")],
  "text.title": [0, "Заголовок", () => "<h1>Язык и тема</h1>"],
  "text.body": [
    0,
    "Текст",
    (text = "Имя видят участники общих списков.") =>
      '<p data-ds="text.body">' + text + "</p>",
  ],
  "text.hint": [
    0,
    "Пояснение",
    (text = "До неё округляется список покупок.") =>
      '<p class="hint" data-ds="text.hint">' + text + "</p>",
  ],
  "text.success": [
    1,
    "Подтверждение",
    () => '<p class="good">Этот никнейм свободен.</p>',
  ],
  "text.error": [
    8,
    "Ошибка",
    (text = "Этот никнейм занят.") =>
      '<p class="bad" data-ds="text.error">' + text + "</p>",
  ],
};

["film", "sport", "weight"].forEach((key, i) => {
  const text = data.ru[["films", "sport", "weight"][i]];
  library["arrival." + key] = [
    6,
    text,
    () => DS.feature(i, text, document.documentElement.className || "light"),
  ];
});
// A short message above the page. The glyph sits in the colour of its section.
DS.toast = (message, { glyph = "Check", tone = "", action = "", to = "" } = {}) =>
  '<div data-ds="toast" class="ds-toast ' +
  tone +
  '" role="status"><i>' +
  art[glyph] +
  "</i><span>" +
  message +
  "</span>" +
  (action
    ? "<button" + (to ? ' data-jump="' + to + '"' : "") + ">" + action + "</button>"
    : "") +
  "</div>";
library.toast = [
  8,
  "Временное уведомление",
  () => DS.toast("Приглашение отозвано"),
];
// Pulling a page down from its top: the page stays, the circle comes out from under the top
// bar, turns while the data is asked for and goes. Here the three moments stand side by side.
DS.pull = () =>
  '<div data-ds="pull" class="ds-pull">' +
  ["pulled", "ready", "busy"]
    .map(
      (state) =>
        '<i class="' +
        state +
        '"><b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg></b></i>',
    )
    .join("") +
  "</div>";
library.pull = [
  8,
  "Обновление свайпом: тянут, можно отпускать, обновляется",
  () => DS.pull(),
];
library["toast.action"] = [
  8,
  "Временное уведомление с отменой",
  () =>
    DS.toast("Пропуск отмечен", { tone: "workouts", action: "Отменить" }).replace(
      'data-ds="toast"',
      'data-ds="toast.action"',
    ),
];
