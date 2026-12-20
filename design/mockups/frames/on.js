const q = new URLSearchParams(location.search),
  pick = q.has("pick"),
  s = Number(q.get("state")),
  main = document.querySelector("main");
const account = q.get("account") === "second" ? "second" : "demo",
  key = "lifebase.9.12." + account;
const standard = account === "demo" ? "alex_42" : "sam_24";
let d = {
  step: s === 9 || s === 10 ? 1 : s >= 11 && s <= 15 ? 2 : 0,
  name: s === 3 ? "" : account === "demo" ? "Alex" : "Sam",
  nick:
    {
      3: "",
      4: "a!",
      5: "alex_17",
      6: "alex_demo",
      7: "alex_17",
      8: "alex_17",
      10: "alex_17",
      16: "alex_demo",
    }[s] ?? standard,
  lang: q.get("lang") === "en" ? "en" : "ru",
  mode: "system",
  selected: s >= 12 && s <= 14 ? [0, 1] : [],
  invite: s === 2,
};
let status = { 5: "checking", 8: "network", 16: "conflict" }[s],
  save = { 13: "busy", 14: "failed", 15: "offline", 17: "done" }[s],
  resume = s === 10,
  timer;
if (!pick && (!s || q.has("resume"))) {
  const draft = JSON.parse(localStorage.getItem(key) || "null");
  if (draft) {
    d = draft;
    resume = true;
    status = save = null;
  }
}
const r = (a, b) => (d.lang === "ru" ? a : b);
const remember = () => {
  if (!pick) {
    localStorage.setItem(key, JSON.stringify(d));
    history.replaceState(
      null,
      "",
      "?state=0&account=" +
        account +
        "&theme=" +
        (q.get("theme") === "dark" ? "dark" : "light"),
    );
  }
};
const { button, field, option } = DS;
const get = (id) => document.getElementById(id);
function check() {
  const nick = d.nick.trim().toLowerCase();
  return !/^[a-z0-9_]{3,30}$/.test(nick)
    ? "invalid"
    : nick === standard
      ? "current"
      : ["admin", "support", "alex_demo"].includes(nick)
        ? "taken"
        : "free";
}
function validate() {
  const st = status || check(),
    invalid = ["invalid", "taken", "conflict"].includes(st);
  get("nick").setAttribute("aria-invalid", invalid);
  get("result").className =
    invalid || st === "network" ? "bad" : st === "free" ? "good" : "";
  get("result").textContent = {
    invalid: r(
      "3–30 {{ru.latinskih_bukv_tsifr_ili_znakov_podchyorki}}.",
      "Use 3–30 letters A–Z, numbers or underscores.",
    ),
    current: r(
      "{{ru.po_niknejmu_vas_uznayut_drugie_uchastniki_}}.",
      "Others can identify you by your username. You can change it in your profile.",
    ),
    checking: r("{{ru.proveryaem}}…", "Checking…"),
    taken: r(
      "{{ru.etot_niknejm_zanyat_poprobujte_drugoj}}.",
      "This username is taken. Try another.",
    ),
    free: r("{{ru.etot_niknejm_svoboden}}.", "This username is available."),
    conflict: r(
      "{{ru.poka_vy_nastraivali_profil_niknejm_zanyali}}.",
      "Someone just took this username. Choose another. Your other choices are still in the draft.",
    ),
    network: r(
      "{{ru.net_seti_ne_udalos_proverit_niknejm}}.",
      "Offline. Could not check your username.",
    ),
  }[st];
  get("next").innerHTML =
    st === "network"
      ? r("{{ru.obnovit}}", "Refresh")
      : r("{{ru.dalee}}", "Next") + art.ArrowRight;
  get("next").disabled = !["current", "free", "network"].includes(st);
}
function verify() {
  clearTimeout(timer);
  status = check() === "invalid" || check() === "current" ? null : "checking";
  validate();
  if (status)
    timer = setTimeout(() => {
      status = navigator.onLine ? null : "network";
      validate();
    }, 350);
}
function render() {
  clearTimeout(timer);
  const theme =
    d.mode === "system"
      ? q.get("theme") === "dark"
        ? "dark"
        : "light"
      : d.mode;
  document.documentElement.className = theme;
  document.documentElement.lang = d.lang;
  const step = d.step,
    busy = save === "busy";
  const head =
    "<header>" +
    DS.brand() +
    button("exit", art.LogOut, "icon", r("{{ru.vyjti}}", "Sign out")) +
    "</header>";
  if (save === "done") {
    main.innerHTML =
      '<section class="ready"><article>' +
      DS.illustration(theme) +
      "<h1>" +
      r("{{ru.profil_nastroen}}", "Profile ready") +
      "</h1><p>" +
      r(
        "{{ru.nastrojki_mozhno_izmenit_v_profile}}.",
        "You can change your settings in your profile.",
      ) +
      "</p>" +
      DS.link(
        "../today.html#" +
          (d.selected.length || s === 17 ? "H1.first" : "H1.empty"),
        r("{{ru.segodnya}}", "Today"),
      ) +
      "</article></section>";
    return;
  }
  const titles = [
    r("{{ru.dobro_pozhalovat_v}} LifeBase", "Welcome to LifeBase"),
    r("{{ru.yazyk_i_tema}}", "Language and theme"),
    r("{{ru.razdely}}", "Sections"),
  ];
  const modes = ["system", "light", "dark"];
  const body =
    step === 0
      ? (d.invite
          ? DS.notice(r("{{ru.vas_priglasil}} @alex", "Invited by @alex"))
          : "") +
        "<div>" +
        field("name", r("{{ru.imya2}}", "Name"), 100) +
        '<p id="nameHint">' +
        r(
          "{{ru.eto_imya_vidyat_uchastniki_vashih_obschih_}}.",
          "Members of your shared watchlists see this name.",
        ) +
        "</p></div>" +
        "<div>" +
        field("nick", r("{{ru.niknejm2}}", "Username"), 30) +
        '<div id="nickHint"><p id="result" role="status"></p></div></div>'
      : step === 1
        ? "<div>" +
          r("{{ru.yazyk2}}", "Language") +
          '<div class="group">' +
          ["ru", "en"]
            .map((l, i) =>
              option(
                l,
                (i ? "English" : "{{ru.russkij}}") +
                  (d.lang === l ? art.Check : ""),
                d.lang === l,
              ),
            )
            .join("") +
          "</div></div><div>" +
          r("{{ru.tema2}}", "Theme") +
          '<div class="group choices">' +
          modes
            .map((m, i) =>
              option(
                m,
                [art.Monitor, art.Sun, art.Moon][i] +
                  r(
                    ["{{ru.sistemnaya}}", "{{ru.svetlaya}}", "{{ru.tyomnaya}}"],
                    ["System", "Light", "Dark"],
                  )[i],
                m === d.mode,
              ),
            )
            .join("") +
          "</div></div>"
        : "<p>" +
          r(
            "{{ru.vyberite_chem_hotite_pol_zovat_sya_mozhno_}}.",
            "Choose what you want to use. You can leave both options off.",
          ) +
          "</p><div>" +
          ["watchlist", "workouts"]
            .map((k, i) => {
              const on = d.selected.includes(i);
              return DS.card(
                "card" + i,
                k,
                i ? art.Dumbbell : art.Clapperboard,
                r(
                  ["{{ru.kinospiski}}", "{{ru.trenirovki2}}"],
                  ["Watchlists", "Workouts"],
                )[i],
                r(
                  [
                    "{{ru.fil_my_i_serialy_dlya_sebya_i_druzej}}",
                    "{{ru.programmy_praktiki_i_progress}}",
                  ],
                  [
                    "Movies and shows for you and friends",
                    "Programs, practices and progress",
                  ],
                )[i],
                on,
                busy,
              );
            })
            .join("") +
          "</div><p>" +
          r(
            "{{ru.pozzhe_eto_mozhno_izmenit_v}} «{{ru.razdelah}}».",
            "You can change this later in Sections.",
          ) +
          "</p>" +
          (save && !busy
            ? '<p role="alert" class="bad">' +
              (save === "offline"
                ? r(
                    "{{ru.net_seti_chernovik_na_ustrojstve_povtorite}}.",
                    "Offline. Your draft is on this device. Retry when connected.",
                  )
                : r(
                    "{{ru.ne_udalos_sohranit_profil_povtorite_popytk}}.",
                    "Could not save your profile. Try again.",
                  )) +
              "</p>"
            : "");
  main.innerHTML =
    head +
    "<section><p>" +
    r(
      "{{ru.shag}} " + (step + 1) + " {{ru.iz}} 3",
      "Step " + (step + 1) + " of 3",
    ) +
    "</p>" +
    DS.progress(step) +
    '<article><h1 tabindex="-1">' +
    titles[step] +
    "</h1>" +
    (resume
      ? DS.notice(
          r(
            "{{ru.prodolzhaem_s_mesta_ostanovki}}.",
            "Picking up where you left off.",
          ),
        )
      : "") +
    body +
    "</article><footer>" +
    (step ? button("back", art.ArrowLeft) : "") +
    button(
      "next",
      busy
        ? r("{{ru.sohranyaem}}…", "Saving…")
        : save
          ? r("{{ru.povtorit}}", "Retry")
          : (step === 2
              ? r("{{ru.gotovo}}", "Finish")
              : r("{{ru.dalee}}", "Next")) + art.ArrowRight,
      "primary",
    ) +
    "</footer></section>" +
    DS.dialog(
      r("{{ru.vyjti_iz_akkaunta}}?", "Sign out?"),
      r(
        "{{ru.chernovik_nastrojki_na_etom_ustrojstve_bud}}.",
        "Your setup draft will be removed from this device.",
      ),
      button("cancel", r("{{ru.ostat_sya}}", "Stay"), "primary"),
      button("logout", r("{{ru.vyjti}}", "Sign out"), "soft"),
    );
  if (step) get("back").ariaLabel = r("{{ru.nazad}}", "Back");
  if (!step) {
    get("name").value = d.name;
    get("nick").value = d.nick;
    validate();
  }
  if (s === 18 && !main.dataset.closed)
    main.querySelector("dialog").showModal();
  if (busy) {
    get("next").setAttribute("aria-busy", "true");
    main.querySelectorAll("button").forEach((b) => (b.disabled = true));
  }
  if (pick) return;
  if (busy) {
    setTimeout(() => {
      localStorage.removeItem(key);
      save = "done";
      render();
    }, 900);
    return;
  }
  function update(id) {
    resume = false;
    remember();
    render();
    if (id) get(id).focus();
    else {
      scrollTo(0, 0);
      main.querySelector("h1").focus({ preventScroll: true });
    }
  }
  if (!resume && s !== 0) remember();
  get("exit").onclick = () => main.querySelector("dialog").showModal();
  get("cancel").onclick = () => {
    main.dataset.closed = 1;
    main.querySelector("dialog").close();
  };
  main.querySelector("dialog").oncancel = () => (main.dataset.closed = 1);
  get("logout").onclick = () => {
    localStorage.removeItem(key);
    location.href = "auth.html?state=0&lang=" + d.lang + "&theme=" + theme;
  };
  if (step)
    get("back").onclick = () => {
      d.step--;
      save = null;
      update();
    };
  get("next").onclick = () => {
    if (!step && status === "network") {
      verify();
      return;
    }
    if (step === 2) save = "busy";
    else {
      if (!step) {
        d.name = d.name.trim() || (account === "demo" ? "Alex" : "Sam");
        d.nick = d.nick.trim().toLowerCase();
      }
      d.step++;
    }
    update();
  };
  if (step === 0) {
    get("name").oninput = (e) => {
      d.name = e.target.value;
      remember();
    };
    get("nick").oninput = (e) => {
      d.nick = e.target.value;
      remember();
      verify();
    };

    if (status === "checking") verify();
  } else if (step === 1) {
    for (const id of [...modes, "ru", "en"])
      get(id).onclick = () => {
        d[modes.includes(id) ? "mode" : "lang"] = id;
        update(id);
      };
  } else
    for (const i of [0, 1]) {
      const el = get("card" + i);
      el.onclick = () => {
        d.selected = d.selected.includes(i)
          ? d.selected.filter((n) => n !== i)
          : [...d.selected, i];
        update(el.id);
      };
      el.onkeydown = (e) => {
        if ([" ", "Enter"].includes(e.key)) {
          e.preventDefault();
          el.click();
        }
      };
    }
}
render();
if (pick) {
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
}
