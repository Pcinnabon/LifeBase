const q = new URLSearchParams(location.search),
  en = q.get("lang") === "en";
document.documentElement.lang = en ? "en" : "ru";
document.documentElement.className =
  q.get("theme") === "dark" ? "dark" : "light";
const current = journeys[+q.get("state") || 0];
const { step, id, base, render } = current;
const tone =
  current.tone ??
  (step <= 18
    ? "watchlist"
    : step <= 21
      ? "workouts"
      : step === 22
        ? "health"
        : step === 26
          ? "expenses"
          : step === 27
            ? "storage"
            : step === 29
              ? "personal"
              : step === 30
                ? "brand"
                : "primary");
const h = DS.home,
  j = (key, ...args) => h("journey." + key, ...args);
// A single letter never starts a new line on its own.
const t = (s) =>
  (String(s).split("|")[en ? 1 : 0] ?? String(s)).replace(
    /(день|дня|day) (?=[AB](?!\p{L}))/giu,
    "$1\u00a0",
  );
let seq = 0;
const jump = (html, to) =>
  to ? html.replace(/^<(\w+)/, '<$1 data-jump="' + to + '"') : html;
const go = (name, to, variant = "main") =>
  jump(
    variant === "danger"
      ? h("member.delete.ready", t(name))
      : DS.button(
          "b" + seq++,
          t(name),
          variant === "main" ? "primary" : variant,
        ),
    to,
  );
const alt = (name, to) => go(name, to, "soft"),
  ghost = (name, to) => go(name, to, "ghost"),
  del = (name, to) => go(name, to, "danger");
const actions = (...items) => j("actions", items.join("")),
  panel = (...items) => j("panel", items.join("")),
  heading = (name) => h("member.heading", t(name));
const field = (name, value = "", error = "") =>
  DS.field("f" + seq++, t(name), 200)
    .replace(
      "<input",
      '<input readonly value="' +
        t(value) +
        '"' +
        (error ? ' aria-invalid="true"' : ""),
    )
    .replace(/ aria-describedby="[^"]*"/, "") +
  (error ? h("text.error", t(error)) : "");
const row = (name, value) => j("row", t(name), t(value)),
  note = (msg) => h("text.body", t(msg)),
  notice = (msg) => DS.notice(t(msg)),
  // The bar is drawn after the page, so a page only says what being offline means here.
  offline = (msg, action = "Обновить|Refresh") => {
    strip = h("offline", t("Нет сети|You’re offline"), t(msg), t(action));
    return "";
  },
  toast = (msg) => DS.toast(t(msg));
const choice = (items, ...selected) =>
  j("choices", t(items).split("/"), selected);
// Working screens open with large type, rare moments with a drawing.
const summary = (value, label, detail, image) =>
  image
    ? h("moment", t(value), t(label), t(detail), image)
    : h("lead", t(value), t(label), t(detail));
const task = (label, detail, to, glyph) =>
  jump(h("task." + tone, t(label), t(detail), glyph), to);
const film = (
  name = "Шарада|Charade",
  detail = "1963 · 1 / 2",
  genre = "Комедия · Детектив|Comedy · Mystery",
) => j("record", t(name), t(detail), t(genre));
const editRow = (name, detail, to, place) =>
  j("editRow", t(name), t(detail), to, place, [
    t("Выше|Move up"),
    t("Ниже|Move down"),
    t("Перетащить|Drag"),
  ]);
const line = (name, detail, to) => jump(j("line", t(name), t(detail)), to);
const timerBar = (time, label, to = "TRAIN.timer", pct = 20) =>
  j(
    "timerBar",
    time,
    t(label),
    to,
    [t("Пауза|Pause"), t("Развернуть таймер|Expand timer")],
    pct,
  );
// Gives each button of a group its own target.
const links = (html, ...targets) => {
  let i = 0;
  return html.replace(/<button/g, (tag) => {
    const to = targets[i++];
    return to ? tag + ' data-jump="' + to + '"' : tag;
  });
};
// The day opened under the month. A click on another day puts it in the address.
let day = Number(q.get("day")) || 14;
// A question or a form opens over the screen that asked for it.
let strip = "",
  meter = "",
  below = null,
  modal = "",
  after = "";
const over = (parent, dialog) => {
  below =
    typeof parent === "string" ? journeys.find((s) => s.id === parent) : parent;
  modal = dialog;
  return below.render();
};
// The sets of a session stand in the bar and stay in sight.
const progress = (...args) => {
  meter = j("progress", ...args);
  return "";
};
const ask = (parent, question, detail, yes, no) =>
  over(parent, DS.dialog(t(question), t(detail), yes, no));
const sheet = (parent, title, ...content) =>
  over(parent, h("sheet", t(title), content.join("")));
// A card that only shows something is left with the cross on a computer.
const card = (parent, title, ...content) =>
  over(parent, h("sheet", t(title), content.join(""), t("Закрыть|Close")));
// Leaving with changes always offers the same two answers. A tap outside or Back stays on the page.
const leaving = (parent, detail, save, discard) =>
  over(
    parent,
    links(
      h(
        "member.save",
        t("Сохранить изменения?|Save changes?"),
        t(detail),
        t("Сохранить|Save"),
        t("Не сохранять|Don’t save"),
      ),
      save,
      discard,
    ),
  );
const confirmAction = (
  question,
  detail,
  action,
  to,
  back,
  variant = "danger",
  parent = back,
) =>
  ask(
    parent,
    question,
    detail,
    go(action, to, variant),
    ghost("Отмена|Cancel", back),
  );
const retry = (reason, to) =>
  summary("Не получилось|Something went wrong", "", reason, "CircleAlert") +
  go("Повторить|Try again", to);

// Workouts has four tabs with Close. Everything deeper is a nested screen with Back only,
// and what lies over a page (an open workout) has Close only.
const workoutTabs = [
  ["Сегодня|Today", "TRAIN.today"],
  ["Программы|Programs", "PROG.list"],
  ["Календарь|Calendar", "CAL.day"],
  ["Статистика|Statistics", "CAL.stats"],
];
const content = render();
const shown = below ?? current;
const fullscreen = [
  "T5",
  "TRAIN.timer",
  "TRAIN.practice",
  "TRAIN.result",
  "STO.shop",
].includes(shown.base);
const tab = workoutTabs.findIndex(([, to]) => to === shown.base);
const words = [t("Назад|Back"), t("Закрыть|Close"), t("Профиль|Profile")];
const head = {
  tone,
  title: t(tab < 0 ? shown.title : "Тренировки|Workouts"),
  sub: shown.sub ? t(shown.sub) : "",
  back: tab < 0 ? shown.previous : "",
  close:
      fullscreen && shown.base !== "TRAIN.result"
        ? shown.base === "STO.shop"
          ? "STO.buy"
          : "TRAIN.today"
        : "H1",
  words,
  offline: meter + strip + (shown.stages ? h("bar.tabs", ...shown.stages()) : ""),
  tools: shown.tools?.() ?? "",
};
// A page with changes holds Save in the bar. Back and Close ask before leaving.
if (shown.saved) {
  head.tools = h("save.busy", t("Сохраняем…|Saving…"));
  if (fullscreen) head.back = "";
}
if (shown.save) {
  head.tools = h(
    "save.ready",
    t("Сохранить|Save"),
    shown.save,
    !below && !shown.failed && !shown.part,
  );
  if (head.back && !shown.part) head.back = shown.leave;
  head.close = shown.leave;
}
if (tab >= 0)
  Object.assign(head, {
    tabs: workoutTabs.map(([name, to]) => [t(name), to]),
    on: tab,
  });
if (shown.tabs)
  Object.assign(head, {
    tabs: shown.tabs.map(([name, to, count]) => [t(name), to, count]),
    on: shown.on,
  });
if (shown.parts)
  Object.assign(head, {
    parts: shown.parts.map(([name, to]) => [t(name), to]),
    part: shown.half,
  });
if (fullscreen && shown.previous === head.close) head.back = "";
// Without a list the page has its own main button.
if (shown.id === "PROG.list") {
  head.tools = h("bar.action", "Plus", t("Добавить|Add"), "PROG.new");
  after += h("fab", t("Добавить|Add"), "PROG.new");
}
document.body.innerHTML = j(
  "layout",
  content + modal,
  fullscreen ? "" : j("rail", tone, en),
  DS.bar(head),
  tone + (shown.base === "TRAIN.timer" ? " timer" : ""),
  after,
);
const question = document.querySelector("dialog");
if (question) {
  question.showModal();
  question.querySelector("h1").focus();
}
document
  .querySelectorAll("[data-ds]")
  .forEach(
    (node, i) => (node.dataset.element = id + "." + node.dataset.ds + "." + i),
  );
if (q.has("pick")) {
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
} else
  document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-jump]");
    if (!link) return;
    const to = link.dataset.jump;
    const index = journeys.findIndex((s) => s.id === to);
    if (journeys[index]?.saved) q.set("saved", "1");
    if (index < 0) location.href = "../" + destination(to);
    else {
      q.set("state", index);
      q.delete("day");
      if (link.dataset.day) q.set("day", link.dataset.day);
      location.search = q.toString();
    }
  });

// After a click on Save the page closes by itself.
if (current.saved && q.has("saved") && !q.has("pick"))
  setTimeout(() => {
    const index = journeys.findIndex((s) => s.id === current.saved);
    q.delete("saved");
    q.set("state", index);
    location.href =
      index < 0 ? "../" + destination(current.saved) : "?" + q;
  }, 900);

// A drawing fills the page: nothing here yet, nothing found, a failure or a result.
document.body.classList.toggle(
  "one-colour",
  !!document.querySelector(".app-moment"),
);
