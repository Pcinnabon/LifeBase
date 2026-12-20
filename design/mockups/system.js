const $ = (s) => document.querySelector(s),
  stage = $("main"),
  world = $("#world");
const tabs = [
  ["{{ru.osnova}}", "9.10 · {{ru.osnova}}", 10, "DS0", "DS0Light", "DS0Dark"],
  ["{{ru.palitra}}", "9.10 · {{ru.palitra}}", 10, "DS1", "DS1Light", "DS1Dark"],
  [
    "{{ru.dejstviya}}",
    "9.10 · {{ru.dejstviya}}",
    10,
    "DS2",
    "DS2Light",
    "DS2Dark",
  ],
  ["{{ru.otsenki}}", "9.10 · {{ru.otsenki}}", 10, "DS3", "DS3Light", "DS3Dark"],
  ["{{ru.sloi}}", "9.10 · {{ru.sloi}}", 10, "DS4", "DS4Light", "DS4Dark"],
  [
    "{{ru.dvizhenie}}",
    "9.10 · {{ru.dvizhenie}}",
    10,
    "DS5",
    "DS5Light",
    "DS5Dark",
  ],
  ["{{ru.ikonki}}", "9.10 · {{ru.ikonki}}", 10, "DS6", "DS6Light", "DS6Dark"],
  ["{{ru.risunki}}", "9.10 · {{ru.risunki}}", 10, "DS7", "DS7Light", "DS7Dark"],
  [
    "{{ru.sostoyaniya2}}",
    "9.10 · {{ru.sostoyaniya2}}",
    10,
    "DS8",
    "DS8Light",
    "DS8Dark",
  ],
  ["{{ru.vybor}}", "9.10 · {{ru.vybor}}", 10, "DS9", "DS9Light", "DS9Dark"],
  [
    "{{ru.kartochki}}",
    "9.10 · {{ru.kartochki}}",
    10,
    "DS10",
    "DS10Light",
    "DS10Dark",
  ],
  [
    "{{ru.vozvrat}}",
    "9.10 · {{ru.vozvrat}}",
    10,
    "DS11",
    "DS11Light",
    "DS11Dark",
  ],
];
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
const themes = ["{{ru.obe_temy}}", "{{ru.svetlaya}}", "{{ru.tyomnaya}}"];
function group(el, list, active, fn) {
  el.replaceChildren(
    ...list.map((name, i) => {
      const b = document.createElement("button");
      b.textContent = name;
      if (fn === openTab) b.id = String(i);
      b.setAttribute("aria-pressed", active === i);
      b.onclick = () => fn(i);
      return b;
    }),
  );
}
function openTab(i) {
  page = i;
  $("#jump").value = i;
  focus = null;
  device = stage.clientWidth < 650 && tabs[i][3] && tabs[i][4] ? 1 : 0;
  if (!tabs[i][4]) theme = 0;
  else if (!tabs[i][5] || theme === 0) theme = 1;
  history.replaceState(null, "", "#" + i);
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
  group(
    $("#device"),
    ["{{ru.vse}}", "{{ru.telefon}}", "{{ru.komp_yuter}}"],
    device,
    (i) => {
      device = i;
      if (i === 2 && !dark) theme = 1;
      render();
    },
  );
  $("#device").hidden = !desktop || !mobile;
  $("#device").style.display = focus || !desktop || !mobile ? "none" : "flex";
  group($("#theme"), themes, theme, (i) => {
    theme = i;
    render();
  });
  $("#theme").style.display =
    focus || !mobile || (device === 2 && !dark) ? "none" : "flex";
  $("h1").textContent = focus ? focus.title : title;
  $("#map").href = "map.html";
  $("#notes").href = "9." + id + ".html";
  $("#hint").textContent = document.body.classList.contains("selecting")
    ? "{{ru.vyberite_element_ili_vydelite_tekst_mysh_y}}"
    : focus
      ? "Esc — {{ru.vernut_sya_k_holstu_koleso_menyaet_masshta}}"
      : "{{ru.nazhmite_na_maket_chtoby_rassmotret_pereta}}";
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
  else if (!mobile)
    add(desktop, 1600, 1100, "{{ru.tajmery}} · 1600 × 1100", 0, 0);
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
          page === 7 ? 1792 : 844,
          "{{ru.telefon}} · " + tone,
          desk || stacked ? 0 : w ? w + 60 : 0,
          desk || stacked ? top : 0,
        );
      if (desk)
        add(
          t === 1 ? desktop : dark,
          1280,
          page === 7 ? 1260 : 800,
          "{{ru.komp_yuter}} · " + tone,
          phones && !stacked ? 460 : 0,
          phones && stacked ? top + (page === 7 ? 1900 : 950) : top,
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
      frame.src = "frames/" + f.file + lang + ".html";
      frame.width = f.width;
      frame.height = f.height;
      frame.title = f.title;
      frame.tabIndex = -1;
      const l = document.createElement("label");
      l.textContent = f.title;
      if (!focus) a.append(l);
      a.append(frame);
      a.onclick = () => {
        if (!dragged) {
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
openTab(tabs[+location.hash.slice(1)] ? +location.hash.slice(1) : 0);

$("#pick").onclick = () => {
  const active = document.body.classList.toggle("selecting");
  $("#pick").setAttribute("aria-pressed", active);
  const pos = [x, y, z];
  render();
  [x, y, z] = pos;
  paint();
};

onhashchange = () =>
  openTab(tabs[+location.hash.slice(1)] ? +location.hash.slice(1) : 0);
