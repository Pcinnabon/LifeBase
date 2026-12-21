const q = new URLSearchParams(location.search),
  state = Number(q.get("state")),
  lang = q.get("lang") === "en" ? "en" : "ru",
  theme = q.get("theme") === "dark" ? "dark" : "light",
  t = data[lang],
  p = t.privacy,
  r = (ru, en) => (lang === "ru" ? ru : en);
document.documentElement.className = theme;
document.documentElement.lang = lang;
const url = (n, opts = {}) => {
  const a = new URLSearchParams(q);
  a.set("state", n);
  for (const [k, v] of Object.entries(opts)) a.set(k, v);
  return "?" + a;
};
const b = (s, n, primary = false) =>
  '<button class="' +
  (primary ? "primary" : "") +
  '" data-go="' +
  n +
  '">' +
  s +
  "</button>";
const home = r("Сегодня", "Today"),
  terms = r("Условия использования", "Terms of use"),
  back = r("Назад", "Back"),
  cancel = r("Отмена", "Cancel"),
  enter = r("Войти через Google", "Sign in with Google"),
  inv = r("Вас приглашает @alex", "Invitation from @alex"),
  doc = state === 2 || state === 3,
  src = Number(q.get("src") || 0),
  origin = Number(q.get("origin") || 0);
let content = "",
  head = DS.brand() + b(lang === "ru" ? "RU ▾" : "EN ▾", 1);
if (doc) {
  head = b("← " + back, src) + DS.brand();
  const blocks =
    state === 2
      ? Object.values(p)
          .filter((x) => x.title)
          .map((x) => [x.title, x === p.contact ? x.notSet : x.text])
      : [
          [
            r("Доступ к LifeBase", "Access to LifeBase"),
            r(
              "Для входа нужен аккаунт Google. Если вы получили приглашение, откройте ссылку и войдите.",
              "Use your Google account to sign in. If you received an invitation, open the link and sign in.",
            ),
          ],
          [
            r("Совместные списки", "Shared lists"),
            r(
              "Участники видят общие записи и оценки друг друга. Изменения в списке видны всей группе.",
              "Members can see shared entries and each other’s ratings. Changes are visible to the whole group.",
            ),
          ],
          [
            r("Личные данные", "Personal data"),
            r(
              "Тренировки и записи веса видны только вам.",
              "Only you can see your workouts and weight entries.",
            ),
          ],
          [
            r("Управление аккаунтом", "Managing your account"),
            r(
              "В профиле можно выйти из аккаунта или запросить его удаление.",
              "You can sign out or request account deletion in your profile.",
            ),
          ],
        ];
  content =
    "<section><h1>" +
    (state === 2 ? p.title : terms) +
    "</h1>" +
    (state === 2
      ? "<p>" +
        p.updated.replace(
          "{{date}}",
          r("12 декабря 2026 г.", "December 12, 2026"),
        ) +
        "</p><p>" +
        p.intro +
        "</p>"
      : "<aside>" +
        r(
          "Макет · Пример текста для обсуждения",
          "Mockup · Sample text for review",
        ) +
        "</aside>") +
    blocks.map(([h, s]) => "<h2>" + h + "</h2><p>" + s + "</p>").join("") +
    b("← " + back, src) +
    "</section>";
} else {
  const notice = {
    4: r("Переходим в Google…", "Opening Google…"),
    5: r(
      "Вход отменён. Вы можете попробовать снова.",
      "Sign-in cancelled. You can try again.",
    ),
    6: r(
      "Не удалось войти. Повторите попытку.",
      "Sign-in failed. Please try again.",
    ),
    7: r(
      "У этого аккаунта нет доступа. Откройте приглашение или смените аккаунт.",
      "This account has no access. Open an invitation or switch accounts.",
    ),
    8: r(
      "Нет сети. Для входа подключитесь к интернету.",
      "You’re offline. Connect to sign in.",
    ),
    9: r(
      "Сессия истекла. Войдите снова, чтобы продолжить.",
      "Your session expired. Sign in again to continue.",
    ),
    10: t.invited,
  };
  const link = (n, s) =>
    '<a href="' + url(n, { src: state }) + '">' + s + "</a>";
  let panel =
    "<h1>" +
    t.headline +
    "</h1><ul>" +
    [t.films, t.sport, t.weight]
      .map((s, i) => DS.feature(i, s, theme))
      .join("") +
    "</ul>" +
    (notice[state]
      ? '<aside role="status" class="' +
        ([6, 7, 8].includes(state) ? "bad" : "") +
        '">' +
        notice[state] +
        "</aside>"
      : "") +
    (state === 4
      ? b(cancel, 5)
      : b(
          state === 7 ? t.other : [6, 8].includes(state) ? t.retry : enter,
          4,
          true,
        )) +
    "<small>" +
    (lang === "ru"
      ? "Продолжая, вы принимаете " +
        link(3, "условия использования") +
        " и подтверждаете, что ознакомились с " +
        link(2, "политикой конфиденциальности") +
        "."
      : "By continuing, you accept the " +
        link(3, terms) +
        " and acknowledge the " +
        link(2, "Privacy Policy") +
        ".") +
    "</small>";
  const next = (title, page) =>
    page === "9.13"
      ? '<a href="../today.html#H1">' + title + " →</a>"
      : page === "9.16"
        ? '<a href="../movies.html#W2">' + title + " →</a>"
        : page === "9.12"
          ? '<a href="on.html?state=' +
            (q.get("kind") === "app" ? 2 : 0) +
            "&account=" +
            (q.get("account") === "second" ? "second" : "demo") +
            "&lang=" +
            lang +
            "&theme=" +
            theme +
            '">' +
            title +
            " →</a>"
          : '<a href="../' +
            page +
            ".html#" +
            { 9.12: "ON.start", 9.13: "H1", 9.16: "W2" }[page] +
            '">' +
            title +
            " →</a>";
  if (state >= 11) {
    const app = state === 12 || q.get("kind") === "app";
    const [title, msg, actions] = {
      11: [
        r("В киносписок", "Join a watchlist"),
        inv + " · " + r("«Вечер кино»", "Movie night"),
        b(r("Присоединиться", "Join"), 14, true) + b(cancel, 15),
      ],
      12: [
        r("В LifeBase", "Join LifeBase"),
        inv,
        b(r("Принять приглашение", "Accept invitation"), 14, true) +
          b(cancel, 0),
      ],
      13: [
        r("Ссылка недействительна", "Invalid invitation"),
        r(
          "Срок действия истёк или ссылку уже использовали. Попросите новое приглашение.",
          "This link expired or has already been used. Ask for a new invitation.",
        ),
        b(t.start, 0, true),
      ],
      14: [
        r("Приглашение принято", "Invitation accepted"),
        app
          ? r("Добро пожаловать в LifeBase!", "Welcome to LifeBase!")
          : r("Вы в списке «Вечер кино».", "You joined Movie night."),
        app
          ? next(r("Настроить профиль", "Set up profile"), "9.12")
          : next(r("Открыть список", "Open list"), "9.16"),
      ],
      15:
        q.get("kind") === "new"
          ? [
              r("Добро пожаловать", "Welcome"),
              r(
                "Осталось настроить профиль.",
                "Set up your profile to continue.",
              ),
              next(r("Начать", "Get started"), "9.12"),
            ]
          : [
              r("Вы вошли", "Signed in"),
              r(
                "Продолжите с того места, где остановились.",
                "Continue where you left off.",
              ),
              next(
                origin === 9 && q.get("kind") !== "switch"
                  ? r("Вернуться в киносписок", "Return to watchlist")
                  : home,
                origin === 9 && q.get("kind") !== "switch" ? "9.16" : "9.13",
              ),
            ],
    }[state];
    panel =
      "<h1>" +
      title +
      "</h1><p>" +
      msg +
      '</p><div class="row">' +
      actions +
      "</div>";
  }
  content =
    "<article>" + DS.illustration(theme) + "<div>" + panel + "</div></article>";
}
document.querySelector("main").innerHTML =
  "<header>" + head + "</header>" + content;
const dialog = document.createElement("dialog");
dialog.innerHTML =
  '<h2 style="margin-top:0">' +
  r("Язык", "Language") +
  "</h2>" +
  ["ru", "en"]
    .map(
      (l) =>
        '<button data-lang="' +
        l +
        '">' +
        (l === "ru" ? "Русский" : "English") +
        (lang === l ? " ✓" : "") +
        "</button>",
    )
    .join("") +
  b(cancel, 0);
document.body.append(dialog);
for (const node of document.querySelectorAll(
  "button,aside,li,small,a,h2,dialog",
)) {
  node.dataset.ds = node.matches("button")
    ? node.classList.contains("primary")
      ? "button.primary"
      : "button.soft"
    : node.matches("dialog")
      ? "dialog"
      : node.matches("aside")
        ? "notice"
        : node.matches("li")
          ? "arrival." +
            ["film", "sport", "weight"][
              Array.from(node.parentElement.children).indexOf(node)
            ]
          : node.matches("h2")
            ? "text.title"
            : "text.body";
}
if (state === 1) dialog.showModal();
if (q.has("pick")) {
  document.addEventListener("click", (e) => e.preventDefault());
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
} else {
  document.onclick = (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    if (dialog.open) {
      if (el.dataset.lang)
        location.href = url(state === 1 ? 0 : state, { lang: el.dataset.lang });
      else dialog.close();
      return;
    }
    const n = Number(el.dataset.go);
    if (n === 1) return dialog.showModal();
    location.href = url(n, {
      origin: n === 4 && [0, 9, 10].includes(state) ? state : origin,
      kind: state === 12 ? "app" : q.get("kind") || "list",
    });
  };
}
if (state === 4) {
  document.documentElement.dataset.autoStep = "signin";
  if (!q.has("pick") || q.has("preview"))
    setTimeout(
      () =>
        location.replace(
          url(
            origin === 10
              ? q.get("kind") === "app"
                ? 12
                : q.get("kind") === "invalid"
                  ? 13
                  : 11
              : 15,
          ),
        ),
      2200,
    );
}
