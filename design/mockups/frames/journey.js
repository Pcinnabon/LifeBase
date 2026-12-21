const q = new URLSearchParams(location.search),
  en = q.get("lang") === "en";
document.documentElement.lang = en ? "en" : "ru";
document.documentElement.className =
  q.get("theme") === "dark" ? "dark" : "light";
const { step, id, base, title, previous, render } =
  journeys[+q.get("state") || 0];
const score = Number(q.get("score"));
const pickedRating =
  Number.isInteger(score) && score >= 1 && score <= 10 ? score : null;
const tone =
  step <= 18
    ? "watchlist"
    : step <= 21
      ? "workouts"
      : step === 22
        ? "health"
        : "primary";
const h = DS.home,
  j = (key, ...args) => h("journey." + key, ...args);
const t = (s) => String(s).split("|")[en ? 1 : 0] ?? String(s);
let seq = 0;
const jump = (html, to) =>
  to ? html.replace(/^<(\w+)/, '<$1 data-jump="' + to + '"') : html;
const go = (name, to, variant = "main") =>
  jump(
    variant === "danger"
      ? h("member.delete.ready", t(name))
      : variant === "soft"
        ? DS.button("b" + seq++, t(name), "soft")
        : DS.button("b" + seq++, t(name), "primary"),
    to,
  );
const alt = (name, to) => go(name, to, "soft"),
  del = (name, to) => go(name, to, "danger");
const actions = (...items) => j("actions", items.join("")),
  panel = (...items) => j("panel", items.join(""));
const field = (name, value = "", error = "") =>
  DS.field("f" + seq++, t(name), 200).replace(
    "<input",
    '<input readonly value="' +
      t(value) +
      '"' +
      (error ? ' aria-invalid="true"' : ""),
  ) + (error ? h("text.error", t(error)) : "");
const row = (name, value) => j("row", t(name), t(value)),
  note = (msg) => h("text.body", t(msg)),
  toast = (msg) => DS.toast(t(msg));
const choice = (items, ...selected) =>
  j("choices", t(items).split("/"), selected);
const summary = (value, label, detail, image) =>
  j(
    "summary",
    t(value),
    t(label),
    t(detail),
    image ||
      {
        watchlist: "MovieNight",
        workouts: "Lift",
        health: "Balance",
        primary: "Device",
      }[tone],
  );
const task = (label, detail, to) =>
  jump(h("task." + tone, t(label), t(detail)), to);
const film = (
  name = "Шарада|Charade",
  detail = "1963 · 1 / 2",
  genre = "Комедия · Детектив|Comedy · Mystery",
) => j("record", t(name), t(detail), t(genre));
const confirmAction = (question, detail, action, to, back) =>
  summary(question, "LifeBase", detail, "CircleAlert") +
  actions(del(action, to), alt("Отмена|Cancel", back));
const retry = (reason, to) =>
  summary(
    "Не получилось|Something went wrong",
    "LifeBase",
    reason,
    "CircleAlert",
  ) + go("Повторить|Try again", to);
const fullscreen = [
  "T5",
  "TRAIN.timer",
  "TRAIN.practice",
  "PROG.edit",
  "PROG.confirm",
].includes(base);
const close =
  base === "PROG.edit"
    ? "PROG.confirm"
    : base === "PROG.confirm"
      ? "PROG.edit"
      : step === 19 && fullscreen
        ? "TRAIN.today"
        : "H1";
document.body.innerHTML = j(
  "layout",
  render(),
  fullscreen ? "" : j("rail", tone, en),
  j("bar", t(title), previous, close, en),
  tone,
);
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
    const to = event.target.closest("[data-jump]")?.dataset.jump;
    if (!to) return;
    const index = journeys.findIndex((s) => s.id === to);
    if (index < 0) location.href = "../" + destination(to);
    else {
      q.set("state", index);
      q.delete("score");
      if (["TITLE.rate.chosen", "TITLE.rate.last"].includes(to)) {
        q.set("score", event.target.textContent);
        q.set("advance", "1");
      }
      location.search = q.toString();
    }
  });

const timedRating = ["TITLE.rate.chosen", "TITLE.rate.last"].includes(id);
if (timedRating) document.documentElement.dataset.autoStep = "rating";
if (timedRating && ((!q.has("pick") && q.has("advance")) || q.has("preview"))) {
  setTimeout(() => {
    q.delete("score");
    q.delete("advance");
    q.set(
      "state",
      journeys.findIndex(
        (s) =>
          s.id ===
          (id === "TITLE.rate.chosen" ? "TITLE.rate.next" : "TITLE.rate.done"),
      ),
    );
    location.replace("?" + q);
  }, 500);
}
