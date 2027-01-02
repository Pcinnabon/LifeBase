// The plan of the day: an item in the colours of its section, the day by the hour, a month
// and a week. The look of the items is the website's own planner.css. Loaded after
// ds-errands.js: rows of a sheet are the same ones.
(() => {
  const add = (key, title, view, sheet = 10) =>
    (library[key] = [
      sheet,
      title,
      (...args) =>
        view(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ]);
  const svg = (paths) =>
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths +
    "</svg>";
  Object.assign(art, {
    PlanBack: svg('<path d="m15 18-6-6 6-6"/>'),
    PlanSettings: svg('<path d="M14 17H5"/><path d="M19 7h-9"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>'),
    PlanCheck: svg(
      '<path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 14V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="m16 20 2 2 4-4"/>',
    ),
    PlanLater: svg(
      '<path d="M16 14v2.2l1.6 1"/><path d="M16 2v4"/><path d="M21 7.500V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.500"/><path d="M3 10h5"/><path d="M8 2v4"/><circle cx="16" cy="16" r="6"/>',
    ),
    PlanSunrise: svg(
      '<path d="M12 2v8"/><path d="m4.930 10.930 1.410 1.410"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.070 10.930-1.410 1.410"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
    ),
    PlanSkip: svg(
      '<path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
    ),
    PlanRefuse: svg(
      '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/>',
    ),
  });
  const to = (id) => (id ? ' data-jump="' + id + '"' : "");
  const words = (name, details) =>
    "<b>" + name + "</b>" + details.filter(Boolean).map((line) => "<small>" + line + "</small>").join("");

  // A tap opens it, the circle marks it done. What is marked in its own section has a way
  // there instead of the circle.
  add(
    "plan.card",
    "Дело плана",
    (
      name = "Отвезти маму к врачу",
      details = ['<span class="plan-source">Личные дела</span> · 30 мин · 0 из 2 пунктов'],
      source = "personal",
      { done = false, plain = false, away = "", open = "", tap = "", label = "Готово" } = {},
    ) =>
      '<div class="plan-card" data-source="' + source + '"' + (done ? " data-over" : "") + ">" +
      "<button" + to(open) + ">" + words(name, details) + "</button>" +
      (away
        ? '<button class="plan-tick" aria-label="' + name + '"' + to(away) + ">" + art.ArrowRight + "</button>"
        : plain
          ? ""
          : '<button class="plan-tick" aria-pressed="' + done + '" aria-label="' + label + ": " + name + '"' + to(tap) + "><span>" + (done ? art.Check : "") + "</span></button>") +
      "</div>",
  );
  // In the draft the whole of it is one answer: into the day or not.
  add(
    "plan.pick",
    "Дело в черновике",
    (name = "Полить цветы", details = ['<span class="plan-source">Личные дела</span> · 10 мин'], source = "personal", on = true, next = "") =>
      '<button class="plan-card" data-source="' + source + '" aria-pressed="' + on + '"' + to(next) + ">" +
      '<span class="plan-text">' + words(name, details) + '</span><span class="plan-tick"><span>' + (on ? art.Check : "") + "</span></span></button>",
  );
  // It only takes up its hours: a quiet ground and nothing to mark.
  add(
    "plan.work",
    "Дело, которое просто занимает время",
    (name = "Работа", details = ['<span class="plan-source">Личные дела</span> · до 19:00'], open = "") =>
      '<div class="plan-card" data-source="personal" data-kind="work"><button' + to(open) + ">" + words(name, details) + "</button></div>",
  );
  add(
    "plan.line",
    "День по часам",
    // [time, what stands there]; a line without a time is the present minute.
    (rows = [["10:00", DS.home("plan.work")], ["", "Сейчас 13:10"]]) =>
      '<ol class="plan-line">' +
      rows
        .map(([time, html]) =>
          time ? "<li><time>" + time + "</time>" + html + "</li>" : '<li class="plan-now">' + html + "</li>",
        )
        .join("") +
      "</ol>",
  );
  // The whole of it asks what to put here, the words under it put the best one at once.
  add(
    "plan.free",
    "Свободное время",
    (length = "Свободно 1 ч", fits = "Поставить сюда: Полить цветы", next = "", slot = "") =>
      '<div class="plan-free">' + (slot ? "<button" + to(slot) + ">" + length + "</button>" : "<span>" + length + "</span>") + (fits ? "<button" + to(next) + ">" + fits + "</button>" : "") + "</div>",
  );
  add(
    "plan.start",
    "Когда начать",
    (time = "15:30", [name, earlier, later] = ["Начало", "Раньше", "Позже"], moves = ["", ""], wheels = "") =>
      '<div class="pl-start" role="group" aria-label="' + name + '">' +
      DS.button("startEarlier", art.Minus, "icon", earlier).replace("<button", "<button" + to(moves[0])) +
      '<button class="pl-time"' + to(wheels) + "><small>" + name + "</small><b>" + time + "</b></button>" +
      DS.button("startLater", art.Plus, "icon", later).replace("<button", "<button" + to(moves[1])) +
      "</div>",
  );
  add(
    "plan.week",
    "Неделя над днём",
    (
      title = "Понедельник, 14 июня",
      days = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map((name, i) => [name, 14 + i, i < 3]),
      chosen = 0,
      today = 0,
      moves = ["Прошлая неделя", "Следующая неделя"],
      next = "",
    ) =>
      '<div class="pl-week"><div class="pl-head"><h2>' + title + "</h2>" +
      DS.button("weekBack", art.PlanBack, "icon", moves[0]) +
      DS.button("weekNext", art.ChevronRight, "icon", moves[1]) +
      '</div><nav class="plan-week">' +
      days
        .map(
          ([name, number, busy], i) =>
            "<a" + to(i === chosen ? "" : next) + (i === chosen ? ' aria-current="page"' : i === today ? ' aria-current="date"' : "") + (busy ? " data-busy" : "") + "><small>" + name + "</small>" + number + "<i></i></a>",
        )
        .join("") +
      "</nav></div>",
  );
  add(
    "plan.meter",
    "Сколько сделано за день",
    (label = "Сделано 1 из 6", part = 17) =>
      '<div class="pl-meter"><p>' + label + '</p><i><b style="width:' + part + '%"></b></i></div>',
  );
  add(
    "plan.question",
    "Дело, которое никто не отметил",
    (title = "Получилось? Полить цветы", detail = "Вчера · и ещё 1", buttons = DS.button("yes", "Сделано", "primary") + DS.button("later", "Позже сегодня", "soft")) =>
      '<section class="jr-panel pl-question"><div><h2>' + title + "</h2><p>" + detail + '</p></div><div class="pl-buttons">' + buttons + "</div></section>",
  );
  const sample = Array.from({ length: 35 }, (_, i) => [i < 1 || i > 30 ? (i < 1 ? 31 : i - 30) : i, i < 1 || i > 30, i === 14 ? ["personal", "storage"] : i === 16 ? ["workouts"] : []]);
  add(
    "plan.month",
    "Месяц",
    (names = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"], days = sample, chosen = 14, next = "") =>
      '<div class="plan-month">' +
      names.map((name) => "<small>" + name + "</small>").join("") +
      days
        .map(
          ([number, outside, dots], i) =>
            "<a" + to(next) + (i === chosen ? ' data-chosen aria-current="date"' : "") + (outside ? " data-outside" : "") + ">" + number +
            '<span class="plan-dots">' + dots.map((source) => '<i data-source="' + source + '"></i>').join("") + "</span></a>",
        )
        .join("") +
      "</div>",
  );
  // Hours from 8 to 23, 44 pixels each. Two at one hour share its width.
  const HOUR = 44;
  const chip = ([name, source, from, length, lane = 0, of = 1], next) => {
    const at = from === undefined ? "" : ' style="top:' + (from - 8) * HOUR + "px;height:" + Math.max(20, length * HOUR - 2) + "px;left:" + (lane / of) * 100 + "%;width:" + 100 / of + '%"';
    return '<button class="plan-chip" ' + (source === "work" ? 'data-source="personal" data-kind="work"' : 'data-source="' + source + '"') + at + to(next) + ">" + name + "</button>";
  };
  add(
    "plan.grid",
    "Неделя по часам",
    (
      // [name, today, without an hour, by the hour]
      days = [["пн 14", true, [["Полить цветы", "personal"]], [["Врач", "personal", 15, 0.5], ["Ужин", "storage", 19.75, 0.75]]], ["вт 15", false, [], [["Работа", "work", 10, 9]]]],
      next = "",
    ) =>
      '<div class="plan-grid" style="--hour:' + HOUR + "px;grid-template-columns:44px repeat(" + days.length + ',minmax(0,1fr))"><span></span>' +
      days
        .map(([name, today, loose]) => "<header><a" + (today ? ' aria-current="date"' : "") + ">" + name + "</a>" + loose.map((one) => chip(one, next)).join("") + "</header>")
        .join("") +
      '<div class="plan-hours">' + Array.from({ length: 15 }, (_, i) => "<span>" + (8 + i) + ":00</span>").join("") + "</div>" +
      days
        .map(
          ([, , , timed]) =>
            '<div class="plan-lane" style="height:' + 15 * HOUR + 'px">' + timed.map((one) => chip(one, next)).join("") + "</div>",
        )
        .join("") +
      "</div>",
  );
})();
