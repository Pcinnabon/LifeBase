const $ = (s) => document.querySelector(s);
screens["TRAIN.result"] = [19, "{{ru.itog_trenirovki}}"];
screens["PROG.confirm"] = [20, "{{ru.vyjti_bez_sohraneniya}}?"];
const samples = {
  W2: [0, "BLineOkS4Light"],
  H1: [2, "BH1Light"],
  A1: [3, "BLineOkS1Light"],
  T5: [4, "BT5Light"],
  "TRAIN.result": [5, "BLineOkS2Light"],
  "TRAIN.timer": [6, "BTimers"],
};
Object.assign(screens, {
  "C1.empty": [14, "{{ru.vse_dostupny}}"],
  "C1.all": [14, "{{ru.vse_vklyucheny}}"],
  "SEC.schedule": [14, "{{ru.raspisanie}}"],
  "SEC.movies": [14, "{{ru.pervyj_kinospisok}}"],
  "SEC.wait": [14, "{{ru.ozhidanie_priglasheniya}}"],
  "SEC.health": [14, "{{ru.ves_i_tsel}}"],
  "SEC.weight": [14, "{{ru.ves_pered_zanyatiem}}"],
  "SEC.saved": [14, "{{ru.zdorov_e_vklyucheno}}"],
  "SEC.resume": [14, "{{ru.nastrojka_prervana}}"],
  "SEC.skip": [14, "{{ru.posle_propuska}}"],
  "SEC.off": [14, "{{ru.otklyucheno}}"],
  "SEC.restore": [14, "{{ru.vozvrat_s_dannymi}}"],
  "SEC.error": [14, "{{ru.oshibka_vklyucheniya}}"],
  "SEC.offline": [14, "{{ru.bez_seti}}"],
  "SEC.loading": [14, "{{ru.zagruzka}}"],
  "SEC.movieOff": [14, "{{ru.otklyuchit_fil_my}}"],
  "SEC.healthOff": [14, "{{ru.otklyuchit_zdorov_e}}"],
  "SEC.invalid": [14, "{{ru.oshibka_vvoda}}"],
  "SEC.retry": [14, "{{ru.oshibka_sohraneniya}}"],
  "SEC.pending": [14, "{{ru.sohranenie}}"],
  "SEC.created": [14, "{{ru.spisok_sozdan}}"],
  "SEC.ready": [14, "{{ru.zanyatie_dobavleno}}"],
  "SEC.disableError": [14, "{{ru.oshibka_otklyucheniya}}"],
});
const graph = {
  H2: "W3 {{ru.otkryt_zapis}}",
  A1: "H1 {{ru.vojti}}|ON.start {{ru.pervyj_vhod}}|A4 {{ru.prodolzhit_priglashenie}}|AUTH.privacy {{ru.dokument}}|AUTH.terms {{ru.dokument}}",
  A4: "A1 {{ru.trebuetsya_vhod}}|W2 {{ru.prinyat_priglashenie}}",
  "ON.start": "ON.name {{ru.nachat}}",
  "ON.name": "ON.theme {{ru.prodolzhit}}",
  "ON.theme": "ON.sections {{ru.prodolzhit}}",
  "ON.sections":
    "H1 {{ru.gotovo_ili_propustit}}|A4 {{ru.vernut_sya_k_priglasheniyu}}",
  H1: "C1 {{ru.razdely}}|PROFILE.root {{ru.avatar}}|W2 {{ru.podborka}} «{{ru.smotrim}}»|TITLE.rate {{ru.otsenit}}|SEC.setup {{ru.nastroit_zanyatiya}}|SEC.movies {{ru.nastroit_fil_my}}|SEC.health {{ru.nastroit_zdorov_e}}|T5 {{ru.nachat_trenirovku}}|TRAIN.practice {{ru.nachat_praktiku}}|Z.weight {{ru.zapisat_ves}}|A4 {{ru.priglashenie}}|H2 {{ru.sobytiya}}",
  C1: "H1 {{ru.glavnaya}}|PROFILE.root {{ru.avatar}}|SEC.setup {{ru.vklyuchit_trenirovki}}|SEC.disable {{ru.otklyuchit}}|W1 {{ru.net_spiskov_ili_neskol_ko}}|W2 {{ru.edinstvennyj_spisok}}|TRAIN.today {{ru.trenirovki2}}|Z.weight {{ru.zdorov_e}}",

  "PROFILE.root":
    "PROFILE.data {{ru.lichnye_dannye}}|PROFILE.ui {{ru.tema_i_yazyk}}|PROFILE.account {{ru.upravlenie}}|PROFILE.about {{ru.spravka}}|P11 {{ru.priglasit}}|C1 {{ru.tol_ko_na_komp_yutere}}",
  "PROFILE.data": "PROFILE.avatar {{ru.vybrat_foto}}",
  "PROFILE.account": "A1 {{ru.vyjti}}",
  W1: "W2 {{ru.vybrat_spisok}}|SHARE.list {{ru.sozdat}}",
  W2: "W3 {{ru.otkryt_fil_m}}|TITLE.add {{ru.dobavit2}}|WL.filters {{ru.nastroit_vydachu}}|TITLE.rate {{ru.bystraya_otsenka}}|SHARE.list {{ru.nastrojki}}",
  W3: "TITLE.edit {{ru.izmenit}}|TITLE.rate {{ru.otsenit}}|TITLE.delete {{ru.udalit}}",
  "TITLE.add": "W2 {{ru.dobavleno}}",
  "TITLE.edit": "W3 {{ru.sohraneno}}",
  "TITLE.delete": "W2 {{ru.podtverdit}}",
  "SHARE.list":
    "W2 {{ru.sozdano}}|SHARE.people {{ru.uchastniki}}|SHARE.invite {{ru.priglasit}}|SHARE.labels {{ru.metki}}|SHARE.leave {{ru.pokinut}}",
  "SHARE.invite": "A4 {{ru.u_poluchatelya_ssylki}}",
  "SHARE.leave": "W1 {{ru.podtverdit_vyhod}}",
  "TRAIN.today":
    "HOME.order {{ru.nastrojki_trenirovok_ocherednost}}|T5 {{ru.nachat}}|TRAIN.practice {{ru.vybrat_versiyu}}|Z.weight {{ru.pered_zanyatiem}}|PROG.list {{ru.programmy}}|CAL.day {{ru.kalendar}}|CAL.stats {{ru.statistika}}",
  T5: "TRAIN.timer {{ru.zapustit_tajmer}}|TRAIN.result {{ru.zavershit}}|TRAIN.today {{ru.svernut}}",
  "TRAIN.practice": "TRAIN.result {{ru.zavershit}}|TRAIN.today {{ru.svernut}}",
  "TRAIN.result": "TRAIN.today {{ru.k_tekuschemu_dnyu}}",
  "PROG.list":
    "PROG.new {{ru.dobavit2}}|PROG.card {{ru.otkryt}}|PROG.archive {{ru.arhiv}}",
  "PROG.new":
    "PROG.practice {{ru.vybrat_praktiku}}|PROG.edit {{ru.s_nulya}}|PROG.card {{ru.obrazets_ili_fajl}} → {{ru.dni}}",
  "PROG.practice": "PROG.card {{ru.vybrat_dni}}",
  "PROG.card": "PROG.edit {{ru.izmenit}}|PROG.archive {{ru.arhivirovat}}",
  "PROG.edit":
    "PROG.confirm {{ru.vyjti_s_izmeneniyami}}|PROG.card {{ru.sohranit}}",
  "PROG.confirm": "PROG.edit {{ru.ostat_sya_sohranit_vvod}}",
  "PROG.archive": "PROG.list {{ru.vosstanovit}}",
  "CAL.day":
    "CAL.bulk {{ru.vybrat_period}}|CAL.shift {{ru.sdvinut_plan}}|T5 {{ru.otkryt_zapis}}|CAL.stats {{ru.statistika}}",
  "CAL.stats": "PROG.card {{ru.vybrat_programmu}}",
  "Z.weight":
    "Z.goal {{ru.izmenit_tsel}}|Z.history {{ru.grafik}}|T5 {{ru.prodolzhit_k_trenirovke}}",
  "PWA.install": "H1 {{ru.zapustit}}",
  "PWA.update": "PWA.sync {{ru.proverit_ochered}}",
  "PWA.sync": "T5 {{ru.prodolzhit_zanyatie}}",
  "PWA.lost": "H1 {{ru.na_glavnuyu}}|A1 {{ru.vojti_snova}}",
};
graph.C1 +=
  "|C1.empty {{ru.net_vklyuchyonnyh}}|C1.all {{ru.vse_vklyucheny}}|SEC.movies {{ru.vklyuchit_fil_my}}|SEC.health {{ru.vklyuchit_zdorov_e}}|SEC.movieOff {{ru.otklyuchit_fil_my}}|SEC.healthOff {{ru.otklyuchit_zdorov_e}}|SEC.error {{ru.oshibka}}|SEC.loading {{ru.zagruzka}}|SEC.offline {{ru.bez_seti}}";
Object.assign(graph, {
  "C1.empty":
    "SEC.setup {{ru.trenirovki2}}|SEC.movies {{ru.fil_my}}|SEC.health {{ru.zdorov_e}}",
  "C1.all":
    "SEC.disable {{ru.trenirovki2}}|SEC.movieOff {{ru.fil_my}}|SEC.healthOff {{ru.zdorov_e}}",
  "SEC.setup":
    "SEC.schedule {{ru.vybrat_zanyatie}}|SEC.skip {{ru.propustit}}|SEC.resume {{ru.zakryt}}",
  "SEC.schedule":
    "SEC.ready {{ru.sohranit}}|SEC.skip {{ru.propustit}}|SEC.resume {{ru.zakryt}}",
  "SEC.movies":
    "SEC.created {{ru.sozdat}}|SEC.wait {{ru.zhdat_ili_propustit}}|SEC.resume {{ru.zakryt}}",
  "SEC.wait": "SEC.movies {{ru.sozdat_spisok}}|A4 {{ru.priglashenie}}",
  "SEC.created": "W2 {{ru.otkryt_spisok}}",
  "SEC.health":
    "Z.weight {{ru.sohranit_ili_propustit}}|SEC.invalid {{ru.oshibka_vvoda}}|SEC.pending {{ru.sohranenie}}|SEC.retry {{ru.sboj}}|SEC.resume {{ru.zakryt}}",
  "SEC.weight": "SEC.saved {{ru.sohranit}}|T5 {{ru.propustit}}",
  "SEC.saved": "T5 {{ru.nachat}}",
  "SEC.disable":
    "SEC.off {{ru.podtverdit}}|C1 {{ru.otmena}}|SEC.disableError {{ru.oshibka}}",
  "SEC.disableError": "SEC.off {{ru.povtorit}}|C1 {{ru.otmena}}",
  "SEC.off": "SEC.restore {{ru.snova_vklyuchit}}",
  "SEC.restore": "TRAIN.today {{ru.otkryt}}",
  "SEC.resume": "SEC.setup {{ru.prodolzhit}}|H1 {{ru.vernut_sya}}",
  "SEC.error": "SEC.health {{ru.povtorit}}",
  "SEC.offline": "C1 {{ru.podklyuchit_sya}}",
  "SEC.loading": "C1 {{ru.zagruzilos}}",
  "SEC.ready": "TRAIN.today {{ru.perejti}}",
  "SEC.skip": "SEC.setup {{ru.dobavit_zanyatie}}",
  "SEC.movieOff":
    "C1 {{ru.otmena}}|C1.empty {{ru.otklyuchit_poslednij_razdel}}",
  "SEC.healthOff": "C1 {{ru.otmena_ili_otklyuchenie}}",
  "SEC.invalid": "SEC.health {{ru.ispravit}}",
  "SEC.retry": "SEC.pending {{ru.povtorit}}",
  "SEC.pending": "Z.weight {{ru.sohraneno}}",
});
graph["TRAIN.today"] += "|SEC.weight {{ru.ves_pered_zanyatiem}}";
const edges = Object.entries(graph).flatMap(([from, line]) =>
  line
    .split("|")
    .map((s) => [from, s.split(" ")[0], s.slice(s.indexOf(" ") + 1)]),
);
const starts = {
  "{{ru.segodnya}}": "H1",
  "{{ru.vhod}}": "A1",
  "{{ru.pervyj_zapusk}}": "ON.start",
  "{{ru.priglashenie}}": "A4",
  "{{ru.razdely}}": "C1",
  "{{ru.profil}}": "PROFILE.root",
  "{{ru.kino}}": "W2",
  "{{ru.trenirovki2}}": "TRAIN.today",
  "{{ru.programmy}}": "PROG.list",
  "{{ru.kalendar}}": "CAL.day",
  "{{ru.zdorov_e}}": "Z.weight",
  "{{ru.bez_seti}}": "PWA.sync",
  "{{ru.ustanovka}}": "PWA.install",
  "{{ru.obnovlenie}}": "PWA.update",
  "{{ru.poterya_dostupa}}": "PWA.lost",
};
const parents = {
  "HOME.order": "TRAIN.today",
  W3: "W2",
  "ON.theme": "ON.name",
  "ON.sections": "ON.theme",
  "PROFILE.avatar": "PROFILE.data",
  "Z.goal": "Z.weight",
  "Z.history": "Z.weight",
  "TRAIN.timer": "T5",
  "TITLE.edit": "W3",
  "TITLE.delete": "W3",
  "TITLE.add": "W2",
  "WL.filters": "W2",
  "CAL.bulk": "CAL.day",
  "CAL.shift": "CAL.day",
  "PROG.confirm": "PROG.edit",
};
const hints = {
  C1: "{{ru.bez_zakrepleniya}}. ⋯ {{ru.otkryvaet_podtverzhdenie_otklyucheniya}}.",
  W1: "{{ru.net_maketa_obschego_spiska_na_korne_razdel}} ×.",
  W2: (route) =>
    '<a href="9.9.html?route=' +
    route +
    '#1">{{ru.pustoj}} W2 ↗</a> · {{ru.odin_spisok_otkryvaetsya_srazu_bez_knopki}} «{{ru.nazad}}». {{ru.pri_neskol_kih_spiskah}} «{{ru.nazad}}» {{ru.vedyot_k}} W1.',
  W3: "{{ru.telefon_otdel_nyj_ekran_bez_nizhnej_paneli}}.",
  H1: "{{ru.telefon_dve_knopki_vnizu_komp_yuter_razdel}}.",
  A4: "{{ru.vneshnyaya_ssylka_sohranyaetsya_pri_vhode_}}.",
  T5: "{{ru.polnyj_ekran_otmena_zaversheniya_ostavlyae}}.",
  "PROG.edit": "{{ru.polnyj_ekran_pri_nesohranyonnyh_izmeneniya}}.",
  "PROG.confirm": "{{ru.ostat_sya_sohranit_vvod_vyjti_sbrosit_izme}}.",
  "TITLE.rate": "{{ru.posle_otsenki_podsvetka_na_polsekundy_mozh}}.",
  "PWA.sync": "{{ru.bez_seti_izmeneniya_zhdut_otpravki_posle_p}}.",
};
const tone = (id) =>
  ({
    16: "#ae1120",
    17: "#ae1120",
    18: "#ae1120",
    19: "#254ddc",
    20: "#254ddc",
    21: "#254ddc",
    22: "#00777d",
  })[screens[id][0]] || "#416614";
const link = (path, text, cls = "") =>
  '<a class="' + cls + '" href="#' + path.join("~") + '">' + text + "</a>";
const current = {
  C1: 0,
  "C1.empty": 1,
  "C1.all": 2,
  "SEC.setup": 3,
  "SEC.schedule": 4,
  "SEC.movies": 5,
  "SEC.wait": 6,
  "SEC.health": 7,
  "SEC.weight": 8,
  "SEC.saved": 9,
  "SEC.resume": 10,
  "SEC.skip": 11,
  "SEC.disable": 12,
  "SEC.off": 13,
  "SEC.restore": 14,
  "SEC.error": 15,
  "SEC.offline": 16,
  "SEC.loading": 17,
  "SEC.movieOff": 18,
  "SEC.healthOff": 19,
  "SEC.invalid": 20,
  "SEC.retry": 21,
  "SEC.pending": 22,
  "SEC.created": 23,
  "SEC.ready": 24,
  "SEC.disableError": 25,
  H1: 0,
  H2: 15,
  "HOME.order": 16,
  A1: 0,
  "AUTH.privacy": 2,
  "AUTH.terms": 3,
  A4: 10,
  "ON.start": 0,
  "ON.name": 1,
  "ON.theme": 9,
  "ON.sections": 11,
};
const board = (id) =>
  id in current
    ? (screens[id][0] === 14
        ? "sections"
        : screens[id][0] === 13
          ? "today"
          : screens[id][0] === 12
            ? "onboarding"
            : "welcome") +
      ".html#" +
      id
    : "9.9.html?route=" + location.hash.slice(1) + "#" + samples[id][0];
const select = $("select");
const categories = [
  "{{ru.obzor}}",
  "{{ru.dizajn_sistema}}",
  "{{ru.nachalo_raboty}}",
  "{{ru.nachalo_raboty}}",
  "{{ru.osnovnye_ekrany}}",
  "{{ru.osnovnye_ekrany}}",
  "{{ru.osnovnye_ekrany}}",
  "{{ru.fil_my}}",
  "{{ru.fil_my}}",
  "{{ru.fil_my}}",
  "{{ru.trenirovki2}}",
  "{{ru.trenirovki2}}",
  "{{ru.trenirovki2}}",
  "{{ru.zdorov_e}}",
  "{{ru.sistemnye_stsenarii}}",
  "{{ru.sistemnye_stsenarii}}",
];
for (const name of new Set(categories)) {
  const group = document.createElement("optgroup");
  group.label = name;
  for (const [id, [step, title]] of Object.entries(screens))
    if (categories[step - 9] === name)
      group.append(new Option(id + " · " + title, id));
  if (group.children.length) select.append(group);
}
select.onchange = () => (location.hash = select.value);
function draw() {
  let path = location.hash.slice(1).split("~");
  if (!path.every((i) => Object.hasOwn(screens, i))) path = ["H1"];
  const id = path.at(-1),
    prev = path.at(-2),
    [step, name, url] = screens[id],
    sample =
      id in current
        ? [
            0,
            (step === 14
              ? "sections"
              : step === 13
                ? "today"
                : step === 12
                  ? "on"
                  : "auth") +
              ".html?state=" +
              current[id] +
              "&lang=ru&theme=light",
          ]
        : samples[id];
  $(".card").id = path.join("~");
  select.value = id;
  $("#board").href = sample ? board(id) : "9.9.html";
  $("nav").innerHTML = Object.entries(starts)
    .map(([n, k]) => link([k], n, k === id ? "active" : ""))
    .join("");
  $(".track").innerHTML =
    "{{ru.put}}　" +
    path
      .slice(0, -1)
      .map((k, i) => link(path.slice(0, i + 1), screens[k][1]) + " → ")
      .join("") +
    "<b>" +
    name +
    "</b>";
  $(".track").scrollLeft = 99999;
  function node(k, label, p) {
    return link(
      p,
      '<i>▶</i><span style="--tone:' +
        tone(k) +
        '"><em>' +
        k +
        "</em>" +
        screens[k][1] +
        "<small>" +
        label +
        (k in current || samples[k] ? " · {{ru.maket}}" : "") +
        "</small></span>",
      "node",
    );
  }
  const forward = (k) =>
    path.includes(k) ? path.slice(0, path.lastIndexOf(k) + 1) : [...path, k];
  $(".left").innerHTML =
    edges
      .filter((e) => e[1] === id)
      .map(([k, , l]) => node(k, l, [k]))
      .join("") || '<div class="node">{{ru.zapusk_prilozheniya}}</div>';
  $(".right").innerHTML =
    edges
      .filter((e) => e[0] === id)
      .map(([, k, l]) =>
        node(k, l, k === "A4" && id === "SHARE.invite" ? [k] : forward(k)),
      )
      .join("") ||
    '<div class="node">↩ {{ru.vernut_sya_posle_dejstviya}}</div>';
  const timer = id === "TRAIN.timer",
    scale = timer ? 0.16 : 0.39;
  const preview = sample
    ? '<a class="preview" aria-label="{{ru.otkryt_maket}}" href="' +
      board(id) +
      '" style="width:' +
      (timer ? 256 : 152) +
      "px;height:" +
      (timer ? 176 : 329) +
      'px"><iframe tabindex="-1" title="' +
      name +
      '" src="frames/' +
      sample[1] +
      (id in current ? "" : ".html") +
      '" width="' +
      (timer ? 1600 : 390) +
      '" height="' +
      (timer ? 1100 : 844) +
      '" style="transform:scale(' +
      scale +
      ')"></iframe></a>'
    : '<div class="stub"><svg width="54" height="60" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="48" height="36" rx="4"/><path d="M4 16H50M27 42V51M14 51H40"/></svg>{{ru.maketa_poka_net}}</div>';
  const desktop = id in current ? sample[1] : { W2: "BDeskW2Light" }[id];
  const card = $(".card");
  card.style.setProperty("--tone", tone(id));
  card.innerHTML =
    "<i>▶</i><em>" +
    id +
    "</em><h1>" +
    name +
    "</h1><small>" +
    (url ? "/" + url : id === "H1" ? "/" : "") +
    "</small>" +
    preview +
    '<div class="actions">' +
    (sample
      ? '<a class="primary" href="' + board(id) + '">{{ru.otkryt_maket}} ↗</a>'
      : "") +
    '<a class="light" href="9.' +
    step +
    ".html#" +
    id +
    '">{{ru.zametki}}</a></div>' +
    (id === "W2" ? hints.W2(path.join("~")) : hints[id] || "");
  if (desktop) {
    const switcher = document.createElement("button");
    switcher.className = "light";
    switcher.textContent = "{{ru.pokazat_komp_yuter}}";
    let wide = false;
    switcher.onclick = () => {
      wide = !wide;
      const box = $(".preview"),
        frame = box.firstChild;
      const width = wide ? Math.min(card.clientWidth - 38, 360) : 152;
      frame.width = wide ? 1280 : 390;
      frame.height = wide ? 800 : 844;
      frame.src =
        "frames/" +
        (wide ? desktop : sample[1]) +
        (id in current ? "" : ".html");
      frame.style.transform = "scale(" + width / frame.width + ")";
      box.style.width = width + "px";
      box.style.height = (width * frame.height) / frame.width + "px";
      switcher.textContent = wide
        ? "{{ru.pokazat_telefon}}"
        : "{{ru.pokazat_komp_yuter}}";
    };
    $(".actions").append(switcher);
  }
  const back =
    (prev === "H1" && id === "TITLE.rate" ? "H1" : parents[id]) ||
    (id === "W2" && prev !== "W1" ? null : prev);
  const returnPath = (k) =>
    path.includes(k) ? forward(k) : [...path.slice(0, -1), k];
  const entryIndex = path
    .slice(0, -1)
    .findLastIndex((k) => ["H1", "C1"].includes(k));
  const beforeWeight =
    step === 22
      ? path.slice(0, -1).findLastIndex((k) => k === "TRAIN.today")
      : -1;
  const origin =
    path[Math.max(entryIndex, beforeWeight)] || (step === 14 ? "C1" : "H1");
  let actions = [];
  if (id === "A1" && prev === "PROFILE.account")
    actions.push(link(["A1"], "{{ru.ostat_sya_na_privetstvii}}"));
  else if (id === "H1") actions.push(link(["C1"], "{{ru.perejti_v_razdely}}"));
  else if (
    ["T5", "TRAIN.practice", "TRAIN.result"].includes(id) &&
    path.includes("H1")
  )
    actions.push(link(forward("H1"), "{{ru.vernut_sya_na_glavnuyu}}"));
  else if (id === "PROG.edit")
    actions.push(
      link(forward("PROG.confirm"), "← {{ru.nazad_s_izmeneniyami}}"),
    );
  else if (id === "PROG.confirm")
    actions.push(
      link(
        path.length >= 3 ? path.slice(0, -2) : ["PROG.card"],
        "{{ru.vyjti_bez_sohraneniya}}",
      ),
    );
  else if (back && id !== "W1" && !(id === "W2" && prev !== "W1"))
    actions.push(
      link(returnPath(back), "← {{ru.nazad}} · " + screens[back][1]),
    );
  if (
    ((step === 14 && id.startsWith("SEC.")) ||
      id === "HOME.order" ||
      (step >= 16 && step <= 22)) &&
    ![
      "T5",
      "TRAIN.practice",
      "PROG.edit",
      "PROG.confirm",
      "TRAIN.timer",
    ].includes(id)
  )
    actions.push(
      link(
        path.includes(origin) ? forward(origin) : [origin],
        "× {{ru.zakryt_razdel}} · " + screens[origin][1] + " (" + origin + ")",
      ),
    );
  $(".panel").innerHTML =
    '<h2>{{ru.vozvrat}}</h2><div class="row">' +
    actions.join("") +
    link([id], "{{ru.otkryt_bez_istorii}}") +
    '</div><p class="sub">N6 · × {{ru.vozvraschaet_k_tochke_vhoda_bez_neyo_na}} H1. {{ru.nazad_podnimaet_na_uroven_otmena_v_dialoge}}.</p>';
}
onhashchange = draw;
draw();
