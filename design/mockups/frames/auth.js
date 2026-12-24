const q = new URLSearchParams(location.search),
  // A state keeps its number when another one leaves the list.
  state = Number(tabs[Number(q.get("state")) || 0][3].slice(1)),
  lang = q.get("lang") === "en" ? "en" : "ru",
  theme = q.get("theme") === "dark" ? "dark" : "light",
  t = data[lang],
  p = t.privacy,
  r = (ru, en) => (lang === "ru" ? ru : en);
document.documentElement.className = theme;
document.documentElement.lang = lang;
const url = (n, opts = {}) => {
  const a = new URLSearchParams(q);
  a.set(
    "state",
    tabs.findIndex((tab) => tab[3] === "M" + n),
  );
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
const terms = r("Условия использования", "Terms of use"),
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
  // The contact comes from the settings of a server, so a board shows it as missing.
  const text = state === 2 ? p : t.terms,
    blocks = Object.values(text)
      .filter((x) => x.title)
      .map((x) => [x.title, x === text.contact ? x.notSet : x.text]);
  content =
    "<section><h1>" +
    text.title +
    "</h1><p>" +
    text.updated.replace(
      "{{date}}",
      state === 2
        ? r("12 декабря 2026 г.", "December 12, 2026")
        : r("24 декабря 2026 г.", "December 24, 2026"),
    ) +
    "</p><p>" +
    text.intro +
    "</p>" +
    blocks.map(([h, s]) => "<h2>" + h + "</h2><p>" + s + "</p>").join("") +
    b("← " + back, src) +
    "</section>";
} else {
  const notice = {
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
      ? DS.button(
          "wait",
          r("Переходим в Google…", "Opening Google…"),
          "primary",
          "",
          "",
          true,
        )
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
  if (state === 12 || state >= 17) {
    const [title, msg, actions, error] = {
      12: [
        r("В LifeBase", "Join LifeBase"),
        inv,
        // Accepting opens the setup at once.
        b(r("Принять приглашение", "Accept invitation"), "", true).replace(
          "data-go",
          'data-to="on.html?state=0&lang=' +
            lang +
            "&theme=" +
            theme +
            '" data-go',
        ) + b(cancel, 0),
      ],
      17: [
        r("Аккаунт удаляется", "Your account is being deleted"),
        r(
          "Он и все данные исчезнут 23 января 2027 г. До этого дня удаление можно отменить, всё останется как было.",
          "It will be gone with all its data on January 23, 2027. Until then you can cancel, and everything stays as it was.",
        ),
        b(r("Отменить удаление", "Keep my account"), "", true).replace(
          "data-go",
          'data-to="today.html?state=0&lang=' +
            lang +
            "&theme=" +
            theme +
            '" data-go',
        ) + b(r("Выйти", "Sign out"), 0),
        state === 18
          ? r(
              "Не удалось отменить удаление. Повторите попытку.",
              "Couldn’t cancel the deletion. Try again.",
            )
          : "",
      ],
    }[state === 18 ? 17 : state];
    panel =
      "<h1>" +
      title +
      "</h1><p>" +
      msg +
      "</p>" +
      (error ? '<aside class="bad" role="alert">' + error + "</aside>" : "") +
      '<div class="row">' +
      actions +
      "</div>";
  }
  content =
    "<article>" + DS.illustration(theme) + "<div>" + panel + "</div></article>";
}
// Before the site knows who is here: the mark alone, then either a page or this summary.
if (state === 14) {
  head = "";
  content =
    '<div class="opening" role="status" aria-label="' +
    r("Открываем LifeBase", "Opening LifeBase") +
    '">' +
    DS.brand() +
    "</div>";
}
if (state === 15 || state === 16) {
  head = DS.brand();
  content =
    '<div class="start">' +
    (state === 15
      ? DS.home(
          "summary.CircleAlert",
          r("LifeBase не загрузился", "LifeBase didn’t load"),
          r(
            "Обычно это ненадолго. Попробуйте ещё раз.",
            "This is usually brief. Please try again.",
          ),
        )
      : DS.home(
          "summary.WifiOff",
          r("Нет сети", "You’re offline"),
          r(
            "На этом устройстве ещё нет сохранённых данных. Подключитесь к интернету.",
            "Nothing is saved on this device yet. Connect to the internet.",
          ),
        )) +
    b(r("Повторить", "Retry"), 14, true) +
    "</div>";
}
document.querySelector("main").innerHTML =
  "<header>" + head + "</header>" + content;
const dialog = document.createElement("dialog");
dialog.innerHTML =
  '<h2 style="margin-top:0;outline:none" tabindex="-1" autofocus>' +
  r("Язык", "Language") +
  "</h2>" +
  '<div class="ds-choices">' +
  ["ru", "en"]
    .map((l) =>
      DS.choice("lang-" + l, l === "ru" ? "Русский" : "English", lang === l)
        .replace("<button", '<button data-lang="' + l + '"'),
    )
    .join("") +
  "</div>" +
  DS.button("cancel", cancel, "ghost");
document.body.append(dialog);
for (const node of document.querySelectorAll(
  "button,aside,li,small,a,h2,dialog",
)) {
  if (node.dataset.ds) continue;
  node.dataset.ds = node.matches("button")
    ? node.classList.contains("primary")
      ? "button.primary"
      : "button.ghost"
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
    if (el.dataset.to) {
      location.href = el.dataset.to;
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
          origin === 10
            ? q.get("kind") === "app"
              ? url(12)
              : "../today.html#H1.join"
            : "today.html?state=0&lang=" + lang + "&theme=" + theme,
        ),
      2200,
    );
}
