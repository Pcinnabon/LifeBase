const $ = (s) => document.querySelector(s);
const paths = {
  pick: "M4 3l16 10-7 1-4 7zM13 14l6 7",
  key: "M14 12a5 5 0 1 0-2-2L3 19v2h4v-3h3v-3z",
  spark: "M10 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 2v6m-3-3h6",
  home: "M3 10l9-8 9 8v11h-7v-7h-4v7H3z",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 3 7 3 8H3c0-1 3-2 3-8M10 21h4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0",
  people: "M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0M2 21a8 8 0 0 1 16 0M18 4a5 5 0 0 1 0 8M22 20c0-3-1-5-3-7",
  film: "M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4",
  wallet: "M20 7V4H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6M21 12h-4v4h4",
  fridge: "M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM5 10h14M15 7v6",
  tasks: "M3 5h6v6H3zM3 17l2 2 4-4M13 6h8M13 12h8M13 18h8",
  calendar: "M3 5h18v16H3zM3 10h18M8 2v5M16 2v5",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  heart: "M12 21L3 12C-2 5 7 0 12 6c5-6 14-1 9 6z",
  monitor: "M2 4h20v13H2zM12 17v4m-5 0h10",
  phone: "M6 2h12v20H6zM11 19h2",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
  fit: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12",
  menu: "M3 6h18M3 12h18M3 18h18",
  copy: "M8 8h13v13H8zM4 16H3V3h13v1",
  right: "M9 6l6 6-6 6",
};
const icon = (key, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
document
  .querySelectorAll("[data-i]")
  .forEach((i) => (i.innerHTML = icon(i.dataset.i)));
// The standalone Sections board keeps its original setup sketches. In Flows
// the corresponding screens come from the feature boards.
const sectionReplacements = {
  "SEC.setup": "PROG.new",
  "SEC.schedule": "PROG.card.days",
  "SEC.movies": "SHARE.list.new",
  "SEC.health": "Z.weight.empty",
  "SEC.saved": "Z.weight",
  "SEC.invalid": "Z.weight.invalid",
};
// Keep shared review IDs while linking to the actual Health frames.
const reviewIds = new Map([
  ["Z.weight.pending", "SEC.pending"],
  ["Z.weight.retry", "SEC.retry"],
]);
const catalog = new Map();
function registerFlowTabs(file, entries) {
  entries.forEach(([, title], index) => {
    const [source, name] = title.split(" · ");
    if (
      file === "sections" &&
      (Object.hasOwn(sectionReplacements, source) ||
        [...reviewIds.values()].includes(source))
    )
      return;
    const id = reviewIds.get(source) ?? source;
    if (catalog.has(id)) throw Error("Duplicate " + id);
    catalog.set(id, {
      source,
      name,
      file: file === "movie" ? "movies" : file,
      index,
    });
  });
}
registerFlowTabs("journey", tabs);
const flows = Object.entries(groups).flatMap(([topic, g]) =>
  g.flows.map((f) => ({ ...f, topic })),
);
const main = $("main"),
  world = $("#world"),
  dialog = $("dialog"),
  input = $("input");
let active,
  desktop = false,
  dark = false,
  lang = "ru",
  width,
  height,
  scale,
  x,
  y,
  drag,
  toast;
const code = (id) =>
  id +
  "-" +
  (desktop ? "D" : "M") +
  (dark ? "D" : "L") +
  "-" +
  lang.toUpperCase();
function navigate() {
  const [route, device, theme, language] = location.hash.slice(1).split("/");
  const key = ["enable", "cinema", "health"].includes(route)
    ? "catalog"
    : route;
  active =
    flows.find((f) => f.key === key) ||
    flows.find((f) => f.key === "first-list");
  desktop = device === "desktop";
  dark = theme === "dark";
  lang = language === "en" ? "en" : "ru";
  document.body.classList.remove("open");
  input.value = "";
  renderMenu();
  render();
}
function url(key) {
  return (
    "#" +
    [key, desktop ? "desktop" : "mobile", dark ? "dark" : "light", lang].join(
      "/",
    )
  );
}
function renderMenu() {
  const raw = input.value.trim().toLowerCase();
  const parts = raw.match(/-([md])([ld])-(ru|en)$/);
  const term = parts ? raw.slice(0, -6) : raw;
  const alias = [...Object.entries(sectionReplacements), ...reviewIds].find(
    ([key]) => key.toLowerCase() === term,
  );
  const exact = alias ? alias[1].toLowerCase() : term;
  const query = exact + (parts?.[0] ?? "");
  $("nav").replaceChildren();
  const known = [...catalog.keys()].some((id) => id.toLowerCase() === exact);
  const topics = Object.entries(groups);
  if (known) {
    const startsHere = (f) => f.nodes[0].id.toLowerCase() === exact;
    topics.sort(
      ([, a], [, b]) =>
        Number(b.flows.some(startsHere)) - Number(a.flows.some(startsHere)),
    );
  }
  for (const [topic, g] of topics) {
    const matches = g.flows.filter((f) =>
      known
        ? f.nodes.some((n) => n.id.toLowerCase() === exact)
        : [
            topic,
            f.title,
            ...f.nodes.flatMap((n) => [n.id, catalog.get(n.id).name]),
          ].some((t) => t.toLowerCase().includes(query)),
    );
    if (!matches.length) continue;
    const d = document.createElement("details");
    d.open = !!query || topic === active.topic;
    d.innerHTML = `<summary>${icon(g.icon)}${topic}<span>${matches.length}</span>${icon("right", 14)}</summary>`;
    for (const f of matches) {
      const a = document.createElement("a");
      a.textContent = f.title;
      a.href = url(f.key);
      a.id = a.hash.slice(1);
      if (f.key === active.key) a.setAttribute("aria-current", "page");
      a.onclick = (e) => {
        e.preventDefault();

        if (parts) {
          desktop = parts[1] === "d";
          dark = parts[2] === "d";
          lang = parts[3];
        }
        history.pushState(null, "", url(f.key));
        navigate();
        if (query) {
          const node = active.nodes.find((n) =>
            [n.id, code(n.id), catalog.get(n.id).name].some(
              (t) => t.toLowerCase() === query,
            ),
          );
          if (node) center(node);
        }
      };
      d.append(a);
    }
    $("nav").append(d);
  }
  if (!$("nav").children.length) $("nav").textContent = "Ничего не найдено";
  if (!query) $("[aria-current]")?.scrollIntoView({ block: "nearest" });
}
input.oninput = renderMenu;
function matrix() {
  world.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
  $("output").textContent = Math.round(scale * 100) + "%";
}
function center(n) {
  x = main.clientWidth / 2 - (n.x + width / 2) * scale;
  y = main.clientHeight / 2 - (n.y + height / 2 + 26) * scale;
  matrix();
}
function zoom(amount, cx = main.clientWidth / 2, cy = main.clientHeight / 2) {
  const next = Math.min(4, Math.max(0.05, scale * amount));
  x = cx + ((x - cx) * next) / scale;
  y = cy + ((y - cy) * next) / scale;
  scale = next;
  matrix();
}
function fit(all = false) {
  const nodes = all
    ? active.nodes
    : active.nodes.filter(
        (n) =>
          n.row < (desktop && main.clientWidth >= 900 ? 2 : 1) && n.col < 3,
      );
  const w = Math.max(...nodes.map((n) => n.x)) + width,
    h = Math.max(...nodes.map((n) => n.y)) + height + 58;
  scale = Math.min(
    all ? 2 : 1,
    (main.clientWidth - 66) / (main.clientWidth < 600 && !all ? width : w),
    (main.clientHeight - 112) / h,
  );
  x = Math.max(33, (main.clientWidth - w * scale) / 2);
  y = Math.max(43, (main.clientHeight - h * scale - 25) / 2);
  matrix();
}
async function copy(id) {
  try {
    await navigator.clipboard.writeText(code(id));
  } catch {
    window.prompt("ID макета", code(id));
    return;
  }
  const status = $("[role=status]");
  status.textContent = "Скопировано · " + code(id);
  status.hidden = false;
  clearTimeout(toast);
  toast = setTimeout(() => (status.hidden = true), 1800);
}
function render() {
  document.documentElement.className = dark ? "dark" : "light";
  $("#topic").textContent =
    active.topic + "  /  " + active.nodes.length + " экр.";
  $("h1").textContent = active.title;
  $("#lang").textContent = lang.toUpperCase();
  $("#desktop").setAttribute("aria-pressed", desktop);
  $("#mobile").setAttribute("aria-pressed", !desktop);
  const forks = active.nodes.filter((n) => n.caption);
  const jump = $("#branch");
  jump.hidden = !forks.length;
  jump.textContent = "Ветки · " + forks.length + " ↓";
  let step = 0;
  jump.onclick = () => {
    const n = forks[step++];
    if (!n) {
      fit();
      step = 0;
      jump.textContent = "Ветки · " + forks.length + " ↓";
      return;
    }
    center(n);
    jump.textContent =
      step === forks.length
        ? "К началу ↑"
        : "Ветка " + (step + 1) + " из " + forks.length + " ↓";
  };
  world.classList.toggle("wide", desktop);
  const fw = desktop ? 1280 : 390,
    fh = desktop ? 800 : 844;
  width = desktop ? 330 : 250;
  height = (width * fh) / fw;
  world.replaceChildren();
  let rows = 0,
    lines = "";
  function place(n, col = 0) {
    n.row = rows;
    n.col = col;
    n.x = col * (width + 88);
    n.y = rows * (height + 147);
    n.children.forEach((child, i) => {
      if (i) rows++;
      place(child, col + 1);
    });
  }
  place(active.nodes[0]);
  for (const n of active.nodes) {
    const { source, name, file, index } = catalog.get(n.id);
    const frame = document.createElement("iframe");
    frame.width = fw;
    frame.height = fh;
    frame.tabIndex = -1;
    frame.title = name;
    frame.src = `frames/${file}.html?pick=1&preview=1&state=${index}&theme=${dark ? "dark" : "light"}&lang=${lang}`;
    frame.style.transform = "scale(" + width / fw + ")";
    const card = document.createElement("article");
    card.style.cssText = `left:${n.x}px;top:${n.y}px;width:${width}px`;
    card.innerHTML = `${n.caption ? "<em>" + n.caption + "</em>" : ""}<strong>${name}</strong><button title="Скопировать ID">${code(n.id)} ${icon("copy", 13)}</button><button class="preview" aria-label="Открыть ${name}" style="width:${width}px;height:${height}px"></button>`;
    const preview = card.lastElementChild;
    card.querySelector("button").onclick = () => copy(n.id);
    const restart = document.createElement("button");
    restart.className = "restart";
    restart.title = "Повторить анимацию";
    restart.setAttribute("aria-label", "Перезапустить " + code(n.id));
    restart.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v6h6M3 9a9 9 0 1 1 0 6"/></svg>';
    restart.hidden = true;
    watchMotion(frame, restart);
    card.append(restart);
    preview.append(frame);
    preview.onclick = () => {
      $("#copy").innerHTML = code(n.id) + icon("copy", 14);
      $("#copy").onclick = () => copy(n.id);
      const board = { auth: "welcome", on: "onboarding" }[file] || file;
      $("#original").href = board + ".html#" + source;
      const large = frame.cloneNode();
      const again = restart.cloneNode(true);
      $("#again").replaceChildren(again);
      watchMotion(large, again);
      large.style.transform = "none";
      large.tabIndex = 0;
      $("dialog section").replaceChildren(large);
      dialog.showModal();
    };
    world.append(card);
    if (n.parent) {
      const start = n.parent.x + width + 7,
        top = n.parent.y + 58 + height / 2,
        end = n.y + 58 + height / 2;
      lines += `<path d="M${start} ${top} h31 V${end} H${n.x - 10} m-8 -6 8 6 -8 6"/>`;
    }
  }
  world.insertAdjacentHTML(
    "afterbegin",
    `<svg class="edges" width="1" height="1" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none">${lines}</svg>`,
  );
  fit();
}
for (const key of ["mobile", "desktop", "theme", "lang"])
  $("#" + key).onclick = () => {
    if (key === "theme") dark = !dark;
    else if (key === "lang") lang = lang === "ru" ? "en" : "ru";
    else desktop = key === "desktop";
    history.replaceState(null, "", url(active.key));
    renderMenu();
    render();
  };
function setPicking(active) {
  document.body.classList.toggle("selecting", active);
  for (const button of document.querySelectorAll(".pick"))
    button.setAttribute("aria-pressed", String(active));
  hideJump();
  for (const frame of document.querySelectorAll("iframe"))
    frame.contentDocument
      ?.querySelector("[data-picked]")
      ?.removeAttribute("data-picked");
}
window.addEventListener("message", (event) => {
  if (!document.body.classList.contains("selecting")) return;
  const frames = [...document.querySelectorAll("iframe")];
  if (!frames.some((frame) => frame.contentWindow === event.source)) return;
  if (event.data?.type === "design-clear") setPicking(false);
  if (event.data?.type === "design-selection") {
    for (const frame of frames)
      if (frame.contentWindow !== event.source)
        frame.contentDocument
          ?.querySelector("[data-picked]")
          ?.removeAttribute("data-picked");
  }
});
for (const button of document.querySelectorAll(".pick"))
  button.onclick = () =>
    setPicking(button.getAttribute("aria-pressed") !== "true");
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("selecting")) {
    event.preventDefault();
    setPicking(false);
  }
});
$("#menu").onclick = () => document.body.classList.add("open");
$("#shade").onclick = () => document.body.classList.remove("open");
$("#close").onclick = () => dialog.close();
dialog.onclose = () => {
  hideJump();
  $("dialog section").replaceChildren();
};
$("#plus").onclick = () => zoom(1.2);
$("#minus").onclick = () => zoom(1 / 1.2);
$("#fit").onclick = () => fit(true);
main.onwheel = (e) => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey)
    zoom(
      Math.exp(-e.deltaY * 0.006),
      e.clientX - main.offsetLeft,
      e.clientY - main.offsetTop,
    );
  else {
    // Some browsers already report Shift and the wheel as a horizontal move.
    const sideways = e.shiftKey && !e.deltaX;
    x -= sideways ? e.deltaY : e.deltaX;
    y -= sideways ? 0 : e.deltaY;
    matrix();
  }
};
main.onpointerdown = (e) => {
  if (e.button === 0) drag = { left: e.clientX - x, top: e.clientY - y };
};
main.onpointermove = (e) => {
  if (!drag || !(e.buttons & 1)) return;
  if (
    !main.hasPointerCapture(e.pointerId) &&
    Math.hypot(e.clientX - drag.left - x, e.clientY - drag.top - y) < 5
  )
    return;
  main.setPointerCapture(e.pointerId);
  x = e.clientX - drag.left;
  y = e.clientY - drag.top;
  matrix();
};
main.onpointerup = main.onpointercancel = () => (drag = null);
window.addEventListener("DOMContentLoaded", () => {
  const used = new Set(flows.flatMap((f) => f.nodes.map((n) => n.id)));
  for (const id of Object.values(sectionReplacements))
    if (!used.has(id)) throw Error("Missing replacement " + id);
  for (const id of catalog.keys())
    if (!used.has(id)) throw Error("Missing scenario for " + id);
  for (const id of used)
    if (!catalog.has(id)) throw Error("Unknown screen " + id);
  $("#total").textContent = flows.length;
  navigate();
  window.onhashchange = navigate;
  window.onresize = () => fit();
});
