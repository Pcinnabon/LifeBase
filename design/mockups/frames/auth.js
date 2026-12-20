const q = new URLSearchParams(location.search),
  state = Number(q.get("state")),
  lang = q.get("lang") === "en" ? "en" : "ru",
  theme = q.get("theme") === "dark" ? "dark" : "light",
  t = data[lang],
  p = t.privacy,
  r = (ru, en) => (lang === "ru" ? ru : en);
document.documentElement.className = theme;
document.documentElement.lang = lang;
const url = (n, opts = {}) => {
  const a = new URLSearchParams(q);
  a.set("state", n);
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
const home = r("{{ru.segodnya}}", "Today"),
  terms = r("{{ru.usloviya_ispol_zovaniya}}", "Terms of use"),
  back = r("{{ru.nazad}}", "Back"),
  cancel = r("{{ru.otmena}}", "Cancel"),
  enter = r("{{ru.vojti_cherez}} Google", "Sign in with Google"),
  inv = r("{{ru.vas_priglashaet}} @alex", "Invitation from @alex"),
  doc = state === 2 || state === 3,
  src = Number(q.get("src") || 0),
  origin = Number(q.get("origin") || 0);
let content = "",
  head = "<strong>LifeBase</strong>" + b(lang === "ru" ? "RU ▾" : "EN ▾", 1);
if (doc) {
  head = b("← " + back, src) + "<strong>LifeBase</strong>";
  const blocks =
    state === 2
      ? Object.values(p)
          .filter((x) => x.title)
          .map((x) => [x.title, x === p.contact ? x.notSet : x.text])
      : [
          [
            r("{{ru.dostup_k}} LifeBase", "Access to LifeBase"),
            r(
              "{{ru.dlya_vhoda_nuzhen_akkaunt}} Google. {{ru.esli_vy_poluchili_priglashenie_otkrojte_ss}}.",
              "Use your Google account to sign in. If you received an invitation, open the link and sign in.",
            ),
          ],
          [
            r("{{ru.sovmestnye_spiski}}", "Shared lists"),
            r(
              "{{ru.uchastniki_vidyat_obschie_zapisi_i_otsenki}}.",
              "Members can see shared entries and each other’s ratings. Changes are visible to the whole group.",
            ),
          ],
          [
            r("{{ru.lichnye_dannye}}", "Personal data"),
            r(
              "{{ru.trenirovki_i_zapisi_vesa_vidny_tol_ko_vam}}.",
              "Only you can see your workouts and weight entries.",
            ),
          ],
          [
            r("{{ru.upravlenie_akkauntom}}", "Managing your account"),
            r(
              "{{ru.v_profile_mozhno_vyjti_iz_akkaunta_ili_zap}}.",
              "You can sign out or request account deletion in your profile.",
            ),
          ],
        ];
  content =
    "<section><h1>" +
    (state === 2 ? p.title : terms) +
    "</h1>" +
    (state === 2
      ? "<p>" +
        p.updated.replace(
          "{{date}}",
          r("12 {{ru.dekabrya}} 2026 {{ru.g}}.", "December 12, 2026"),
        ) +
        "</p><p>" +
        p.intro +
        "</p>"
      : "<aside>" +
        r(
          "{{ru.maket_primer_teksta_dlya_obsuzhdeniya}}",
          "Mockup · Sample text for review",
        ) +
        "</aside>") +
    blocks.map(([h, s]) => "<h2>" + h + "</h2><p>" + s + "</p>").join("") +
    b("← " + back, src) +
    "</section>";
} else {
  const notice = {
    4: r("{{ru.perehodim_v}} Google…", "Opening Google…"),
    5: r(
      "{{ru.vhod_otmenyon_vy_mozhete_poprobovat_snova}}.",
      "Sign-in cancelled. You can try again.",
    ),
    6: r(
      "{{ru.ne_udalos_vojti_povtorite_popytku}}.",
      "Sign-in failed. Please try again.",
    ),
    7: r(
      "{{ru.u_etogo_akkaunta_net_dostupa_otkrojte_prig}}.",
      "This account has no access. Open an invitation or switch accounts.",
    ),
    8: r(
      "{{ru.net_seti_dlya_vhoda_podklyuchites_k_intern}}.",
      "You’re offline. Connect to sign in.",
    ),
    9: r(
      "{{ru.sessiya_istekla_vojdite_snova_chtoby_prodo}}.",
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
      .map((s, i) => "<li><i>" + data[theme][i + 1] + "</i>" + s + "</li>")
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
      ? b(cancel, 5)
      : b(
          state === 7 ? t.other : [6, 8].includes(state) ? t.retry : enter,
          4,
          true,
        )) +
    "<small>" +
    (lang === "ru"
      ? "{{ru.prodolzhaya_vy_prinimaete}} " +
        link(3, "{{ru.usloviya_ispol_zovaniya2}}") +
        " {{ru.i_podtverzhdaete_chto_oznakomilis_s}} " +
        link(2, "{{ru.politikoj_konfidentsial_nosti}}") +
        "."
      : "By continuing, you accept the " +
        link(3, terms) +
        " and acknowledge the " +
        link(2, "Privacy Policy") +
        ".") +
    "</small>";
  const next = (title, page) =>
    page === "9.13"
      ? '<a href="../today.html#H1">' + title + " →</a>"
      : page === "9.12"
        ? '<a href="on.html?state=' +
          (q.get("kind") === "app" ? 2 : 0) +
          "&account=" +
          (q.get("account") === "second" ? "second" : "demo") +
          "&lang=" +
          lang +
          "&theme=" +
          theme +
          '">' +
          title +
          " →</a>"
        : '<a href="../' +
          page +
          ".html#" +
          { 9.12: "ON.start", 9.13: "H1", 9.16: "W2" }[page] +
          '">' +
          title +
          " →</a>";
  if (state >= 11) {
    const app = state === 12 || q.get("kind") === "app";
    const [title, msg, actions] = {
      11: [
        r("{{ru.v_kinospisok}}", "Join a watchlist"),
        inv + " · " + r("«{{ru.vecher_kino}}»", "Movie night"),
        b(r("{{ru.prisoedinit_sya}}", "Join"), 14, true) + b(cancel, 15),
      ],
      12: [
        r("{{ru.v}} LifeBase", "Join LifeBase"),
        inv,
        b(r("{{ru.prinyat_priglashenie}}", "Accept invitation"), 14, true) +
          b(cancel, 0),
      ],
      13: [
        r("{{ru.ssylka_nedejstvitel_na}}", "Invalid invitation"),
        r(
          "{{ru.srok_dejstviya_istyok_ili_ssylku_uzhe_ispo}}.",
          "This link expired or has already been used. Ask for a new invitation.",
        ),
        b(t.start, 0, true),
      ],
      14: [
        r("{{ru.priglashenie_prinyato}}", "Invitation accepted"),
        app
          ? r("{{ru.dobro_pozhalovat_v}} LifeBase!", "Welcome to LifeBase!")
          : r(
              "{{ru.vy_v_spiske}} «{{ru.vecher_kino}}».",
              "You joined Movie night.",
            ),
        app
          ? next(r("{{ru.nastroit_profil}}", "Set up profile"), "9.12")
          : next(r("{{ru.otkryt_spisok}}", "Open list"), "9.16"),
      ],
      15:
        q.get("kind") === "new"
          ? [
              r("{{ru.dobro_pozhalovat}}", "Welcome"),
              r(
                "{{ru.ostalos_nastroit_profil}}.",
                "Set up your profile to continue.",
              ),
              next(r("{{ru.nachat}}", "Get started"), "9.12"),
            ]
          : [
              r("{{ru.vy_voshli}}", "Signed in"),
              r(
                "{{ru.prodolzhite_s_togo_mesta_gde_ostanovilis}}.",
                "Continue where you left off.",
              ),
              next(
                origin === 9 && q.get("kind") !== "switch"
                  ? r("{{ru.vernut_sya_v_kinospisok}}", "Return to watchlist")
                  : home,
                origin === 9 && q.get("kind") !== "switch" ? "9.16" : "9.13",
              ),
            ],
    }[state];
    panel =
      "<h1>" +
      title +
      "</h1><p>" +
      msg +
      '</p><div class="row">' +
      actions +
      "</div>";
  }
  content =
    "<article><figure>" +
    data[theme][0] +
    "</figure><div>" +
    panel +
    "</div></article>";
}
document.querySelector("main").innerHTML =
  "<header>" + head + "</header>" + content;
const dialog = document.createElement("dialog");
dialog.innerHTML =
  '<h2 style="margin-top:0">' +
  r("{{ru.yazyk2}}", "Language") +
  "</h2>" +
  ["ru", "en"]
    .map(
      (l) =>
        '<button data-lang="' +
        l +
        '">' +
        (l === "ru" ? "{{ru.russkij}}" : "English") +
        (lang === l ? " ✓" : "") +
        "</button>",
    )
    .join("") +
  b(cancel, 0);
document.body.append(dialog);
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
    const n = Number(el.dataset.go);
    if (n === 1) return dialog.showModal();
    location.href = url(n, {
      origin: n === 4 && [0, 9, 10].includes(state) ? state : origin,
      kind: state === 12 ? "app" : q.get("kind") || "list",
    });
  };
  if (state === 4)
    setTimeout(
      () =>
        location.replace(
          url(
            origin === 10
              ? q.get("kind") === "app"
                ? 12
                : q.get("kind") === "invalid"
                  ? 13
                  : 11
              : 15,
          ),
        ),
      2200,
    );
}
