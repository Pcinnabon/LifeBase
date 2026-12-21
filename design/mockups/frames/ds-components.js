// Shared static mockup templates. IDs are stable links into the 9.10 component library.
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
  option: (id, label, on) =>
    `<button data-ds="choices.${on ? "selected" : "default"}" id="${id}" aria-pressed="${on}">${label}</button>`,
  progress: (current, total = 3) =>
    '<div class="progress" data-ds="progress">' +
    Array.from(
      { length: total },
      (_, i) => '<b class="' + (i <= current ? "active" : "") + '"></b>',
    ).join("") +
    "</div>",
  card: (id, k, icon, title, detail, on, busy = false) =>
    `<div data-ds="card.${on ? "selected" : "default"}" role="checkbox" tabindex="${busy ? -1 : 0}" class="card" id="${id}" aria-checked="${on}" style="--accent:var(--${k});--ink:var(--on-${k})"><i>${icon}</i><div><b>${title}</b><p>${detail}</p></div><span class="box">${on ? art.Check : ""}</span></div>`,
  dialog: (title, description, primary, secondary) =>
    `<dialog data-ds="dialog" aria-labelledby="question"><h1 id="question" tabindex="-1" autofocus>${title}</h1><p>${description}</p>${primary}${secondary}</dialog>`,
  brand: () =>
    '<strong data-ds="brand"><img src="../../../web/public/favicon.svg" width="28" height="28" alt="">LifeBase</strong>',
  illustration: (theme) =>
    '<figure data-ds="illustration">' + data[theme][0] + "</figure>",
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
      DS.option("language", "Русский" + art.Check, true) +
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
DS.toast = (message) =>
  '<div data-ds="toast" class="ds-toast" role="status">' + message + "</div>";
library.toast = [
  8,
  "Временное уведомление",
  () => DS.toast("Приглашение отозвано"),
];
