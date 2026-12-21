const profileBoard = location.pathname.endsWith("/profile.html");
const moviesBoard = location.pathname.endsWith("/movies.html");
const journeyBoard = location.pathname.endsWith("/journey.html");
const journeyFrame = journeyBoard
  ? "frames/journey.html"
  : moviesBoard
    ? "frames/movies.html"
    : profileBoard
      ? "frames/profile.html"
      : "frames/sections.html";
const $ = (s) => document.querySelector(s),
  stage = $("main"),
  world = $("#world");
if (profileBoard || moviesBoard || journeyBoard)
  tabs.forEach(([label], i) =>
    $("#jump").add(new Option(i + 1 + " · " + label, i)),
  );
$("#jump").onchange = (e) => openTab(+e.target.value);
let lang = "ru";
$("#lang").onclick = () => {
  lang = lang === "ru" ? "en" : "ru";
  $("#lang").textContent = lang === "ru" ? "EN" : "RU";
  render();
};
let page = 0,
  device = 0,
  theme = 1,
  focus = null,
  x = 0,
  y = 0,
  z = 1,
  w,
  h,
  frames = [];
const themes = ["Обе темы", "Светлая", "Тёмная"];
function group(el, list, active, fn) {
  el.replaceChildren(
    ...list.map((name, i) => {
      const b = document.createElement("button");
      b.textContent = name;
      if (fn === openTab) b.id = tabs[i][1].split(" ")[0];
      b.setAttribute("aria-pressed", active === i);
      b.onclick = () => fn(i);
      return b;
    }),
  );
}
let ratingTimer, selectedScore, previousScore;
function openTab(i) {
  clearTimeout(ratingTimer);
  if (
    journeyBoard &&
    !["TITLE.rate.chosen", "TITLE.rate.last", "TITLE.rate.correct"].includes(
      journeys[i].id,
    )
  )
    selectedScore = null;
  page = i;
  $("#jump").value = i;
  focus = null;
  device = stage.clientWidth < 650 && tabs[i][3] && tabs[i][4] ? 1 : 0;
  if (!tabs[i][4]) theme = 0;
  else if (!tabs[i][5] || theme === 0) theme = 1;
  history.replaceState(
    null,
    "",
    location.search + "#" + tabs[i][1].split(" ")[0],
  );
  render();
  $("nav [aria-pressed=true]").scrollIntoView({
    block: "nearest",
    inline: "center",
  });
}
function render() {
  const [name, title, id, mobile, desktop, dark] = tabs[page];
  document.body.classList.toggle("single", !!focus);
  group(
    $("nav"),
    tabs.map((t) => t[0]),
    page,
    openTab,
  );
  $("nav [aria-pressed=true]").scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
  group($("#device"), ["Все", "Телефон", "Компьютер"], device, (i) => {
    device = i;
    if (i === 2 && !dark) theme = 1;
    render();
  });
  $("#device").hidden = !desktop || !mobile;
  $("#device").style.display = focus || !desktop || !mobile ? "none" : "flex";
  group($("#theme"), themes, theme, (i) => {
    theme = i;
    render();
  });
  $("#theme").style.display =
    focus || !mobile || (device === 2 && !dark) ? "none" : "flex";
  $("h1").textContent = focus ? focus.title : title;
  $("#play").href =
    journeyFrame +
    "?state=" +
    page +
    "&lang=" +
    lang +
    "&theme=" +
    ((focus?.file.endsWith("Dark") ?? theme === 2) ? "dark" : "light");
  $("#map").href =
    "map.html#" +
    (journeyBoard
      ? journeys[page].base
      : moviesBoard
        ? movieStates[page].base
        : profileBoard
          ? profileStates[page].base
          : tabs[page][1].split(" ")[0]);
  $("#notes").href = "9." + id + ".html";
  $("#hint").textContent = document.body.classList.contains("selecting")
    ? "Выберите элемент или выделите текст мышью · Для перемещения холста выключите выделение"
    : focus
      ? "Esc — вернуться к холсту · Колесо меняет масштаб"
      : "Нажмите на макет, чтобы рассмотреть · Перетаскивайте холст · Колесо меняет масштаб";
  frames = [];
  w = h = 0;
  const stacked = stage.clientWidth < 650;
  function add(file, width, height, caption, left, top) {
    if (!file) return;
    frames.push({ file, width, height, title: caption, left, top });
    w = Math.max(w, left + width);
    h = Math.max(h, top + height);
  }
  if (focus) add(focus.file, focus.width, focus.height, focus.title, 0, 0);
  else if (!mobile) add(desktop, 1600, 1100, "Таймеры · 1600 × 1100", 0, 0);
  else {
    const variants = theme ? [theme] : [1, 2];
    const phones = device !== 2,
      desk = desktop && device !== 1;
    for (const t of variants) {
      const suffix = t === 1 ? "Light" : "Dark",
        tone = themes[t];
      const top = h ? h + 100 : 0;
      if (phones)
        add(
          mobile + suffix,
          390,
          844,
          "Телефон · " + tone,
          desk || stacked ? 0 : w ? w + 60 : 0,
          desk || stacked ? top : 0,
        );
      if (desk)
        add(
          t === 1 ? desktop : dark,
          1280,
          800,
          "Компьютер · " + tone,
          phones && !stacked ? 460 : 0,
          phones && stacked ? top + 950 : top,
        );
    }
  }
  world.replaceChildren(
    ...frames.map((f) => {
      const a = document.createElement("article");
      a.tabIndex = 0;
      a.setAttribute("role", "button");
      a.setAttribute("aria-label", f.title);
      a.style.cssText =
        "left:" +
        f.left +
        "px;top:" +
        f.top +
        "px;width:" +
        f.width +
        "px;height:" +
        f.height +
        "px";
      const frame = document.createElement("iframe");
      frame.src =
        journeyFrame +
        "?pick=1&state=" +
        page +
        "&lang=" +
        lang +
        "&theme=" +
        (f.file.endsWith("Dark") ? "dark" : "light");
      if (journeyBoard && selectedScore) frame.src += "&score=" + selectedScore;
      frame.width = f.width;
      frame.height = f.height;
      frame.title = f.title;
      frame.tabIndex = -1;
      const l = document.createElement("label");
      l.textContent = f.title;
      if (!focus) a.append(l);
      a.append(frame);
      a.onclick = (event) => {
        if (!dragged) {
          if (
            (moviesBoard || journeyBoard) &&
            !document.body.classList.contains("selecting")
          ) {
            const rect = frame.getBoundingClientRect();
            const target = frame.contentDocument
              ?.elementFromPoint(
                (event.clientX - rect.left) / z,
                (event.clientY - rect.top) / z,
              )
              ?.closest("[data-jump]");
            if (target) {
              if (
                journeyBoard &&
                target.dataset.jump === "W2" &&
                journeys[page].base === "TITLE.rate" &&
                new URLSearchParams(location.search).get("from") === "today"
              ) {
                location.href = "today.html#H1.rating";
                return;
              }
              const next = (journeyBoard ? journeys : movieStates).findIndex(
                (item) => item.id === target.dataset.jump,
              );
              if (next >= 0) {
                const dest = target.dataset.jump;
                if (journeyBoard && target.closest(".jr-scale")) {
                  selectedScore = Number(target.textContent);
                  if (dest === "TITLE.rate.chosen")
                    previousScore = selectedScore;
                }
                if (dest === "TITLE.rate.correct")
                  selectedScore = previousScore;
                openTab(next);
                if (["TITLE.rate.chosen", "TITLE.rate.last"].includes(dest)) {
                  const after =
                    dest === "TITLE.rate.chosen"
                      ? "TITLE.rate.next"
                      : "TITLE.rate.done";
                  const ready = world.querySelector("iframe");
                  ready.addEventListener(
                    "load",
                    () => {
                      if (page === next)
                        ratingTimer = setTimeout(
                          () =>
                            openTab(journeys.findIndex((s) => s.id === after)),
                          500,
                        );
                    },
                    { once: true },
                  );
                }
                return;
              }
              location.href = journeyBoard
                ? destination(target.dataset.jump)
                : "journey.html#" + target.dataset.jump;
              return;
            }
          }
          focus = focus ? null : f;
          render();
        }
      };
      a.onkeydown = (e) => {
        if (e.key === "Enter") {
          dragged = false;
          a.click();
        }
      };
      return a;
    }),
  );
  fit();
}
function paint() {
  world.style.transform = "translate(" + x + "px," + y + "px) scale(" + z + ")";
  world
    .querySelectorAll("label")
    .forEach(
      (l) => (l.style.transform = "scale(" + Math.min(2.4, 1 / z) + ")"),
    );
  $("#percent").textContent = Math.round(z * 100) + "%";
  stage.style.backgroundPosition = x + "px " + y + "px";
}
function fit() {
  const W = stage.clientWidth,
    H = stage.clientHeight - 78,
    pad = focus ? 8 : 36;
  z = Math.max(0.05, Math.min((W - 32) / w, (H - pad) / h, 1.5));
  x = (W - w * z) / 2;
  y = pad + (H - pad - h * z) / 2;
  paint();
}
function zoom(
  v,
  cx = stage.clientWidth / 2,
  cy = (stage.clientHeight - 70) / 2,
) {
  const next = Math.max(0.05, Math.min(4, v));
  x = cx - ((cx - x) * next) / z;
  y = cy - ((cy - y) * next) / z;
  z = next;
  paint();
}
let dragged = false,
  start;
stage.onpointerdown = (e) => {
  if (e.target.closest("footer")) return;
  dragged = false;
  start = [e.clientX, e.clientY, x, y];
  e.target.setPointerCapture(e.pointerId);
};
stage.onpointermove = (e) => {
  if (!start) return;
  const dx = e.clientX - start[0],
    dy = e.clientY - start[1];
  if (Math.hypot(dx, dy) > 4) dragged = true;
  if (dragged) {
    x = start[2] + dx;
    y = start[3] + dy;
    paint();
  }
};
stage.onpointerup = stage.onpointercancel = () => (start = null);
stage.onwheel = (e) => {
  e.preventDefault();
  zoom(
    z * Math.exp(-e.deltaY * 0.0015),
    e.clientX,
    e.clientY - stage.getBoundingClientRect().top,
  );
};
$("#more").onclick = () => zoom(z * 1.25);
$("#less").onclick = () => zoom(z / 1.25);
$("#percent").onclick = () => zoom(1);
$("#fit").onclick = fit;
$("#close").onclick = () => {
  focus = null;
  render();
};
$("#full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
onkeydown = (e) => {
  if (e.key === "Escape" && focus) $("#close").click();
  if (e.key === "0") fit();
  if (e.key === "+") zoom(z * 1.25);
  if (e.key === "-") zoom(z / 1.25);
};
onresize = () => render();
openTab(
  Math.max(
    0,
    tabs.findIndex(
      (t) => t[1].split(" ")[0] === decodeURIComponent(location.hash.slice(1)),
    ),
  ),
);

$("#pick").onclick = () => {
  const active = document.body.classList.toggle("selecting");
  $("#pick").setAttribute("aria-pressed", active);
  const pos = [x, y, z];
  render();
  [x, y, z] = pos;
  paint();
};

onhashchange = () =>
  openTab(
    Math.max(
      0,
      tabs.findIndex(
        (t) =>
          t[1].split(" ")[0] === decodeURIComponent(location.hash.slice(1)),
      ),
    ),
  );
