const q = new URLSearchParams(location.search),
  s = Number(q.get("state")),
  en = q.get("lang") === "en",
  r = (a, b) => (en ? b : a),
  h = DS.home;
document.documentElement.lang = en ? "en" : "ru";
document.documentElement.className =
  q.get("theme") === "dark" ? "dark" : "light";
const today = r("{{ru.segodnya}}", "Today"),
  sections = r("{{ru.razdely}}", "Sections"),
  work = r("{{ru.trenirovki2}}", "Workouts"),
  watch = r("{{ru.kinospiski}}", "Watchlists"),
  health = r("{{ru.zdorov_e}}", "Health"),
  cancel = r("{{ru.otmena}}", "Cancel"),
  open = r("{{ru.otkryt}}", "Open"),
  order = s >= 16 && s <= 19;
const menu = [
  [today, "House"],
  [watch, "Clapperboard"],
  [work, "Dumbbell"],
  [health, "Activity"],
  [sections, "Inbox"],
];
const main = document.querySelector("main");
main.insertAdjacentHTML(
  "beforebegin",
  '<nav id="rail"><header>' +
    DS.brand() +
    "</header>" +
    menu
      .map(([title, k], i) =>
        h(
          order && i === 2
            ? "menu.workouts"
            : "menu." + (!order && !i ? "active" : "default"),
          title,
          k,
        ),
      )
      .join("") +
    "</nav>",
);
if (!order)
  main.insertAdjacentHTML("afterend", h("bar.bottom", today, sections));
const btn = (id, label, kind = "primary") => DS.button(id, label, kind),
  title = (t) => h("group.title", t),
  summary = (icon, a, b) => h("summary." + icon, a, b);
const strength = r("{{ru.silovaya_trenirovka}}", "Strength training"),
  morning = r("{{ru.utrennyaya_zaryadka}}", "Morning stretches"),
  routine = r("{{ru.praktika2}}", "Practice"),
  program = r("{{ru.programma}}", "Program"),
  start = r("{{ru.nachat}}", "Start"),
  skip = r("{{ru.propustit}}", "Skip"),
  more = r("{{ru.eschyo}}", "More"),
  body = r("{{ru.zapisat_ves}}", "Log weight"),
  cont = r("{{ru.prodolzhit}}", "Continue");
const movie = r("{{ru.dal_nij_bereg}}", "Distant Shore"),
  season = r("{{ru.sezon2}} 2 · {{ru.seriya2}} 4", "Season 2 · Episode 4"),
  now = r("{{ru.prodolzhim_prosmotr}}?", "Keep watching?"),
  unrated = r("{{ru.otsenit_prosmotrennoe}}", "Rate watched titles"),
  ratings = r("3 {{ru.fil_ma_bez_otsenki}}", "3 unrated movies"),
  invite = r("{{ru.priglashenie_v_kinospisok}}", "Watchlist invitation"),
  club = r("{{ru.mira_vecher_kino}}", "Mira · Movie night");
const cinema = h("task.watchlist", now, movie + " · " + season),
  weight = h(
    "task.health",
    body,
    r("{{ru.poslednyaya_zapis_vchera}}", "Last recorded yesterday"),
  ),
  rating = h("task.watchlist", unrated, ratings, "Star"),
  inv = h("task.watchlist", invite, club, "Mail");
const feed = [
  [
    "ListPlus",
    r(
      "{{ru.mira_dobavila}} «{{ru.dal_nij_bereg}}»",
      "Mira added Distant Shore",
    ),
    r("{{ru.vecher_kino}}", "Movie night"),
    "14:20",
  ],
  [
    "Star",
    r("{{ru.lev_otsenil}} «{{ru.severnyj_veter}}»", "Leo rated North Wind"),
    r("8 {{ru.iz}} 10 · {{ru.vyhodnye}}", "8 out of 10 · Weekend"),
    "12:05",
  ],
  [
    "CircleCheck",
    r("{{ru.mira_posmotrela}} «{{ru.orbitu}}»", "Mira finished Orbit"),
    r("{{ru.vecher_kino}}", "Movie night"),
    "10:40",
  ],
  [
    "Play",
    r("{{ru.lev_nachal}} «{{ru.letnij_dozhd}}»", "Leo started Summer Rain"),
    r("{{ru.vyhodnye}}", "Weekend"),
    "09:30",
  ],
  [
    "CheckCheck",
    r("{{ru.mira_otmetila_novuyu_seriyu}}", "Mira marked an episode watched"),
    movie + " · S2 E4",
    "08:15",
  ],
];
let hero = "",
  cards = "",
  events = "",
  dialog = "";
const list = (n = 3) =>
  title(r("{{ru.sobytiya}}", "Activity")) +
  '<div class="events">' +
  feed
    .slice(0, n)
    .map(([k, ...args]) => h("event." + k, ...args))
    .join("") +
  "</div>";
const plan = (practice = false, resume = false) =>
  h(
    "hero.workouts" + (resume ? "" : "Plan"),
    practice ? routine : r("{{ru.sila_nedelya}} 3", "Strength · Week 3"),
    practice
      ? morning
      : s === 23
        ? r(
            "{{ru.silovaya_trenirovka_dlya_myshts_spiny_i_pl}}",
            "Strength training for the back and shoulders with an extended warm-up",
          )
        : r("{{ru.spina_i_plechi}}", "Back and shoulders"),
    resume
      ? r(
          "{{ru.vypolneno}} 8 {{ru.iz}} 15 {{ru.podhodov}}",
          "8 of 15 sets complete",
        )
      : practice
        ? r("{{ru.korotkaya_ili_polnaya_versiya}}", "Short or full version")
        : r(
            "5 {{ru.uprazhnenij}} · 15 {{ru.podhodov}}",
            "5 exercises · 15 sets",
          ),
    resume ? cont : start,
    resume ? "" : skip,
    more,
    practice ? "Activity" : "Dumbbell",
  );
const go = (tone, a, b, c, d = open, glyph) =>
  h("hero." + tone, a, b, c, d, "", more, glyph);
const tryAgain = btn("retry", r("{{ru.povtorit}}", "Retry"));
if (order) {
  const names = [
    strength,
    morning,
    r("{{ru.koordinatsiya}}", "Coordination"),
    r("{{ru.rastyazhka}}", "Stretching"),
  ];
  const ids = s === 16 ? [0, 1, 2, 3] : [1, 0, 2, 3];
  cards =
    "<p>" +
    r(
      "{{ru.peretaschite_stroki_ili_ispol_zujte_strelk}}.",
      "Drag rows or use the arrows. Of today’s sessions, the highest one on this list appears first.",
    ) +
    "</p>";
  if (s === 18)
    cards += h(
      "notice.workouts",
      r("{{ru.poryadok_sohranyon}}", "Order saved"),
    );
  if (s === 19)
    cards +=
      '<p class="bad" role="alert">' +
      r(
        "{{ru.ne_udalos_sohranit_prover_te_soedinenie_i_}}.",
        "Could not save. Check your connection and try again.",
      ) +
      "</p>";
  cards += ids
    .map((id, i) =>
      h(
        "sort." +
          (i === 0
            ? s === 17
              ? "drag"
              : "first"
            : i === 3
              ? "last"
              : "middle"),
        names[id],
        id % 2 ? routine : program,
        r("{{ru.vyshe}}", "Move up"),
        r("{{ru.nizhe}}", "Move down"),
        r("{{ru.peretaschit}}", "Drag"),
      ).replaceAll('id="middleChevron', 'id="row' + i + "Chevron"),
    )
    .join("");
  cards +=
    '<div id="buttons">' +
    h(
      "action.save",
      s === 19 ? r("{{ru.povtorit}}", "Retry") : r("{{ru.sohranit}}", "Save"),
    ) +
    h("action.cancel", cancel) +
    "</div>";
} else
  switch (s) {
    case 2:
      cards =
        title(r("{{ru.s_chego_nachnyom}}?", "Where shall we start?")) +
        h(
          "task.workouts",
          r("{{ru.nastroit_trenirovki}}", "Set up workouts"),
          r(
            "{{ru.vybrat_programmu_ili_praktiku}}",
            "Choose a program or practice",
          ),
        ) +
        h(
          "task.watchlist",
          r("{{ru.nastroit_kinospiski}}", "Set up watchlists"),
          r(
            "{{ru.sozdat_spisok_ili_prinyat_priglashenie}}",
            "Create a list or accept an invitation",
          ),
        );
      break;
    case 3:
      cards =
        summary(
          "Inbox",
          r("{{ru.vyberite_razdely}}", "Choose your sections"),
          r(
            "{{ru.zdes_poyavyatsya_zadachi_iz_podklyuchyonny}}.",
            "Tasks from your enabled sections will appear here.",
          ),
        ) + btn("choose", r("{{ru.otkryt_razdely}}", "Browse sections"));
      break;
    case 4:
    case 5:
      cards = summary(
        "CircleCheck",
        r("{{ru.na_segodnya_vsyo}}", "All done for today"),
        s === 5
          ? r(
              "{{ru.na_zavtra_poka_nichego_ne_zaplanirovano}}.",
              "Nothing planned for tomorrow yet.",
            )
          : r("{{ru.mozhno_otdohnut}}.", "Time to relax."),
      );
      if (s === 4)
        cards +=
          title(r("{{ru.zavtra}}", "Tomorrow")) +
          [morning, strength, r("{{ru.rastyazhka}}", "Stretching")]
            .map((v, i) => h("summary.line", v, i + 1))
            .join("");
      break;
    case 10:
      hero = go(
        "health",
        health,
        body,
        r("{{ru.vchera}} · 72,4 {{ru.kg}}", "Yesterday · 72.4 kg"),
        r("{{ru.zapisat}}", "Log weight"),
      );
      cards = cinema + rating;
      break;
    case 11:
    case 25:
      hero = go(
        s === 25 ? "film" : "watchlist",
        now,
        movie,
        s === 25 ? r("{{ru.fil_m}} · 2025", "Movie · 2025") : season,
        r("{{ru.otkryt}} «{{ru.smotrim}}»", "Open Watching"),
      );
      cards = rating;
      events = list();
      break;
    case 12:
      hero = go(
        "watchlist",
        watch,
        unrated,
        ratings,
        r("{{ru.otsenit}}", "Rate"),
        "Star",
      );
      break;
    case 13:
      hero = go(
        "watchlist",
        invite,
        r("{{ru.vecher_kino}}", "Movie night"),
        r(
          "{{ru.mira_priglashaet_vas_v_spisok}}",
          "Mira invited you to a watchlist",
        ),
        r("{{ru.posmotret}}", "Review"),
        "Mail",
      );
      cards =
        h(
          "task.watchlist",
          r("{{ru.priglashenie_v_razdel}}", "Section invitation"),
          r("{{ru.lev_kinospiski}}", "Leo · Watchlists"),
          "Mail",
        ) + cinema;
      break;
    case 14:
      cards =
        summary(
          "CircleAlert",
          r("{{ru.priglashenie_nedostupno}}", "Invitation unavailable"),
          r(
            "{{ru.srok_dejstviya_istyok_ili_priglashenie_oto}}.",
            "The invitation expired or was revoked.",
          ),
        ) + btn("home", r("{{ru.na_glavnuyu}}", "Go home"));
      break;
    case 15:
      cards = list(5);
      break;
    case 20:
      cards =
        title(r("{{ru.zagruzhaem_zadachi}}…", "Loading tasks…")) +
        h("task.loading").repeat(3);
      break;
    case 21:
      cards =
        summary(
          "CircleAlert",
          r("{{ru.ne_udalos_zagruzit_zadachi}}", "Could not load tasks"),
          r(
            "{{ru.prover_te_podklyuchenie_k_internetu}}.",
            "Check your internet connection.",
          ),
        ) + tryAgain;
      break;
    case 22:
      cards =
        summary(
          "WifiOff",
          r("{{ru.net_seti}}", "You’re offline"),
          r(
            "{{ru.sohranyonnye_zanyatiya_dostupny_v_trenirov}}.",
            "Saved sessions are available in Workouts.",
          ),
        ) +
        btn("work", work) +
        btn("retry", r("{{ru.povtorit}}", "Retry"), "soft");
      break;
    case 24:
    case 27:
      hero = plan(true);
      cards =
        h(
          "notice.workouts",
          s === 24
            ? r("{{ru.trenirovka_zavershena}}", "Workout complete")
            : r("{{ru.propusk_otmechen}}", "Workout skipped"),
        ) + cinema;
      events = list();
      break;
    case 26:
      hero = plan();
      cards =
        DS.notice(
          r(
            "{{ru.vy_v_spiske}} «{{ru.vecher_kino}}»",
            "You joined Movie night",
          ),
        ) +
        cinema +
        weight;
      break;
    default:
      if (s !== 1) hero = plan(s === 6 || s === 8, s === 7);
      cards = cinema + (s === 6 ? inv : weight);
      events = list(s === 1 ? 5 : 3);
      if (s === 8 || s === 9) {
        const opts =
          s === 8
            ? [
                r("{{ru.korotkaya}} · 5 {{ru.minut}}", "Short · 5 min"),
                r("{{ru.polnaya}} · 12 {{ru.minut}}", "Full · 12 min"),
              ]
            : [
                r("{{ru.net_vremeni}}", "Busy"),
                r("{{ru.boleyu}}", "Sick"),
                r("{{ru.net_zhelaniya}}", "Not feeling it"),
                r("{{ru.den_otdyha}}", "Rest day"),
              ];
        dialog = h(
          "dialog.options",
          s === 8
            ? r("{{ru.vyberite_versiyu}}", "Choose a version")
            : r("{{ru.prichina_propuska}}", "Reason for skipping"),
          opts.map((v, i) => h("action.cancel", v, "opt" + i)).join("") +
            h("action.cancel", cancel),
        );
      }
  }
const bar = h(
  "bar." +
    (order
      ? "section"
      : hero
        ? s === 10
          ? "health"
          : [11, 12, 13, 25].includes(s)
            ? "watchlist"
            : "workouts"
        : "compact"),
  order ? r("{{ru.ocherednost}}", "Session order") : today,
  r("{{ru.nazad}}", "Back"),
  r("{{ru.zakryt}}", "Close"),
  r("{{ru.profil}}", "Profile"),
  r("{{ru.tema2}}", "Theme"),
);
main.innerHTML =
  bar +
  hero +
  '<div id="content"><div class="stack">' +
  cards +
  "</div>" +
  (events ? '<div class="stack">' + events + "</div>" : "") +
  "</div>" +
  dialog;
if (dialog) {
  const d = document.querySelector("dialog");
  d.showModal();
  d.querySelector("h1").focus();
  d.oncancel = (e) => e.preventDefault();
}

if (q.has("pick")) {
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
}
