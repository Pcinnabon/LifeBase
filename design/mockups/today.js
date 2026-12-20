const $ = (s) => document.querySelector(s),
  stage = $("main"),
  world = $("#world");
const tabs = [
  ["{{ru.segodnya}}", "H1 · {{ru.segodnya}}", 13, "M0", "D0Light", "D0Dark"],
  [
    "{{ru.svyornutaya_shapka}}",
    "H1.compact · {{ru.svyornutaya_shapka}}",
    13,
    "M1",
    "D1Light",
    "D1Dark",
  ],
  [
    "{{ru.posle_nastrojki}}",
    "H1.first · {{ru.posle_nastrojki}}",
    13,
    "M2",
    "D2Light",
    "D2Dark",
  ],
  [
    "{{ru.net_razdelov}}",
    "H1.empty · {{ru.net_razdelov}}",
    13,
    "M3",
    "D3Light",
    "D3Dark",
  ],
  [
    "{{ru.na_zavtra}}",
    "H1.tomorrow · {{ru.na_zavtra}}",
    13,
    "M4",
    "D4Light",
    "D4Dark",
  ],
  [
    "{{ru.svobodnyj_den}}",
    "H1.clear · {{ru.svobodnyj_den}}",
    13,
    "M5",
    "D5Light",
    "D5Dark",
  ],
  [
    "{{ru.praktika_pervoj}}",
    "H1.practice · {{ru.praktika_pervoj}}",
    13,
    "M6",
    "D6Light",
    "D6Dark",
  ],
  [
    "{{ru.prodolzhit}}",
    "H1.resume · {{ru.prodolzhit}}",
    13,
    "M7",
    "D7Light",
    "D7Dark",
  ],
  [
    "{{ru.vybor_versii}}",
    "H1.version · {{ru.vybor_versii}}",
    13,
    "M8",
    "D8Light",
    "D8Dark",
  ],
  [
    "{{ru.prichina_propuska}}",
    "H1.skip · {{ru.prichina_propuska}}",
    13,
    "M9",
    "D9Light",
    "D9Dark",
  ],
  ["{{ru.ves}}", "H1.weight · {{ru.ves}}", 13, "M10", "D10Light", "D10Dark"],
  ["{{ru.kino}}", "H1.movies · {{ru.kino}}", 13, "M11", "D11Light", "D11Dark"],
  [
    "{{ru.bez_otsenki}}",
    "H1.rating · {{ru.bez_otsenki}}",
    13,
    "M12",
    "D12Light",
    "D12Dark",
  ],
  [
    "{{ru.priglasheniya}}",
    "H1.invite · {{ru.priglasheniya}}",
    13,
    "M13",
    "D13Light",
    "D13Dark",
  ],
  [
    "{{ru.priglashenie_nedostupno}}",
    "H1.expired · {{ru.priglashenie_nedostupno}}",
    13,
    "M14",
    "D14Light",
    "D14Dark",
  ],
  ["{{ru.sobytiya}}", "H2 · {{ru.sobytiya}}", 13, "M15", "D15Light", "D15Dark"],
  [
    "{{ru.ocherednost}}",
    "HOME.order · {{ru.ocherednost}}",
    13,
    "M16",
    "D16Light",
    "D16Dark",
  ],
  [
    "{{ru.peretaskivanie}}",
    "HOME.drag · {{ru.peretaskivanie}}",
    13,
    "M17",
    "D17Light",
    "D17Dark",
  ],
  [
    "{{ru.sohraneno}}",
    "HOME.saved · {{ru.sohraneno}}",
    13,
    "M18",
    "D18Light",
    "D18Dark",
  ],
  [
    "{{ru.ne_sohraneno}}",
    "HOME.failed · {{ru.ne_sohraneno}}",
    13,
    "M19",
    "D19Light",
    "D19Dark",
  ],
  [
    "{{ru.zagruzka}}",
    "H1.loading · {{ru.zagruzka}}",
    13,
    "M20",
    "D20Light",
    "D20Dark",
  ],
  [
    "{{ru.oshibka}}",
    "H1.error · {{ru.oshibka}}",
    13,
    "M21",
    "D21Light",
    "D21Dark",
  ],
  [
    "{{ru.bez_seti}}",
    "H1.offline · {{ru.bez_seti}}",
    13,
    "M22",
    "D22Light",
    "D22Dark",
  ],
  [
    "{{ru.dlinnyj_tekst}}",
    "H1.long · {{ru.dlinnyj_tekst}}",
    13,
    "M23",
    "D23Light",
    "D23Dark",
  ],
  [
    "{{ru.posle_zanyatiya}}",
    "H1.return · {{ru.posle_zanyatiya}}",
    13,
    "M24",
    "D24Light",
    "D24Dark",
  ],
  [
    "{{ru.tol_ko_fil_my}}",
    "H1.film · {{ru.tol_ko_fil_my}}",
    13,
    "M25",
    "D25Light",
    "D25Dark",
  ],
  [
    "{{ru.posle_prinyatiya}}",
    "H1.accepted · {{ru.posle_prinyatiya}}",
    13,
    "M26",
    "D26Light",
    "D26Dark",
  ],
  [
    "{{ru.posle_propuska}}",
    "H1.skipped · {{ru.posle_propuska}}",
    13,
    "M27",
    "D27Light",
    "D27Dark",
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
  history.replaceState(null, "", "#" + tabs[i][1].split(" ")[0]);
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
  $("#play").href =
    "frames/today.html?state=" +
    page +
    "&lang=" +
    lang +
    "&theme=" +
    ((focus?.file.endsWith("Dark") ?? theme === 2) ? "dark" : "light");
  $("#map").href =
    "map.html#" +
    (page === 15 ? "H2" : page >= 16 && page <= 19 ? "HOME.order" : "H1");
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
          844,
          "{{ru.telefon}} · " + tone,
          desk || stacked ? 0 : w ? w + 60 : 0,
          desk || stacked ? top : 0,
        );
      if (desk)
        add(
          t === 1 ? desktop : dark,
          1280,
          800,
          "{{ru.komp_yuter}} · " + tone,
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
        "frames/today.html?pick=1&state=" +
        page +
        "&lang=" +
        lang +
        "&theme=" +
        (f.file.endsWith("Dark") ? "dark" : "light");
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
