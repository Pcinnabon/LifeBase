(() => {
  const q = new URLSearchParams(location.search),
    s = +q.get("state"),
    en = q.get("lang") === "en",
    r = (a, b) => (en ? b : a),
    h = DS.home;
  document.documentElement.lang = en ? "en" : "ru";
  document.documentElement.className =
    q.get("theme") === "dark" ? "dark" : "light";
  const main = document.querySelector("main"),
    today = r("{{ru.segodnya}}", "Today"),
    catalog = r("{{ru.razdely}}", "Sections"),
    work = r("{{ru.trenirovki2}}", "Workouts"),
    film = r("{{ru.fil_my}}", "Movies"),
    health = r("{{ru.zdorov_e}}", "Health"),
    skip = r("{{ru.propustit}}", "Skip"),
    save = r("{{ru.sohranit}}", "Save"),
    cancel = r("{{ru.otmena}}", "Cancel"),
    off = r("{{ru.otklyuchit}}", "Disable"),
    retry = r("{{ru.povtorit}}", "Retry"),
    morning = r("{{ru.zaryadka}}", "Morning routine"),
    tennis = r("{{ru.trenirovka_po_tennisu}}", "Tennis training"),
    club = r("{{ru.vecher_kino}}", "Movie night"),
    weight = r("{{ru.ves_kg}}", "Weight, kg"),
    schedule = r("{{ru.pn_sr_pt}}", "Mon, Wed, Fri");
  const data = [
    [
      "workouts",
      work,
      "Dumbbell",
      r(
        "{{ru.zanyatiya_raspisanie_i_progress}}",
        "Sessions, schedule and progress",
      ),
    ],
    [
      "watchlist",
      film,
      "Clapperboard",
      r(
        "{{ru.lichnye_i_obschie_kinospiski}}",
        "Personal and shared watchlists",
      ),
    ],
    [
      "health",
      health,
      "Activity",
      r("{{ru.ves_tsel_i_istoriya_izmerenij}}", "Weight, goal and history"),
    ],
  ];
  const cat = [0, 1, 2, 10, 12, 13, 15, 16, 17, 18, 19, 25].includes(s);
  const enabled =
    s === 1
      ? []
      : s === 13
        ? [1, 2]
        : s === 8
          ? [0, 1]
          : [0, 10, 15, 16].includes(s)
            ? [0, 1]
            : [0, 1, 2];
  const menu = [
    [today, "House"],
    ...enabled.map((i) => data[i].slice(1, 3)),
    [catalog, "Inbox"],
  ];
  const section = [5, 6, 23].includes(s)
    ? 1
    : [7, 9, 20, 21, 22].includes(s)
      ? 2
      : 0;
  main.insertAdjacentHTML(
    "beforebegin",
    '<nav id="rail"><header>' +
      DS.brand() +
      "</header>" +
      menu
        .map(([label, k]) =>
          h(
            "menu." +
              (label === (cat ? catalog : data[section][1])
                ? cat
                  ? "active"
                  : data[section][0]
                : "default"),
            label,
            k,
          ),
        )
        .join("") +
      "</nav>",
  );
  if (cat)
    main.insertAdjacentHTML("afterend", h("bar.catalog", today, catalog));
  const title = (t) => h("group.title", t),
    btn = (t, id = "skip") =>
      cat
        ? DS.button(id, t, "soft")
        : h("action." + data[section][0] + "Soft", t, id),
    start = (t, id = "next") => h("start." + data[section][0], t, id);
  const field = (k, label, v = "", bad = false) =>
    DS.field(k, label, 80)
      .replace(
        "<input",
        '<input value="' + v + '" ' + (bad ? 'aria-invalid="true"' : ""),
      )
      .replace(' aria-describedby="' + k + 'Hint"', "");
  const info = (t, error = false) =>
    "<p " +
    (error ? 'class="bad" ' : "") +
    'data-ds="text.' +
    (error ? "error" : "body") +
    '">' +
    t +
    "</p>";
  const task = (i, label, d, g) => h("task." + data[i][0], label, d, g);
  const cards = (list, on) =>
    list
      .map((i) => {
        const [tone, name, , desc] = data[i],
          resume = s === 10 && !i;
        return h(
          (resume ? "resume" : on ? "enabled" : "available") + "." + tone,
          name,
          resume ? r("{{ru.prodolzhit_nastrojku}}", "Continue setup") : desc,
          r("{{ru.vklyuchit}}", "Enable"),
          off,
        );
      })
      .join("");
  let body = "",
    modal = "";
  if (cat) {
    const rest = data.map((_, i) => i).filter((i) => !enabled.includes(i));
    body =
      (enabled.length
        ? title(r("{{ru.moi_razdely}}", "My sections")) + cards(enabled, true)
        : "") +
      (rest.length
        ? title(r("{{ru.dostupnye}}", "Available")) + cards(rest, false)
        : "");
    if (s === 17) body = h("task.loading").repeat(3);
    if (s === 15 || s === 16)
      body +=
        info(
          s === 15
            ? r(
                "{{ru.ne_udalos_vklyuchit}} «{{ru.zdorov_e}}».",
                "Could not enable Health.",
              )
            : r(
                "{{ru.net_seti_podklyuchites_chtoby_vklyuchit_ra}}.",
                "You’re offline. Reconnect to enable this section.",
              ),
          true,
        ) + btn(retry, "retry");
    if ([12, 18, 19, 25].includes(s)) {
      const i = s === 18 ? 1 : s === 19 ? 2 : 0;
      const explanation = [
        r(
          "{{ru.raspisanie_prodolzhit_dejstvovat_propusche}}.",
          "Your schedule will stay active. Missed sessions will affect statistics and streaks.",
        ),
        r(
          "{{ru.vy_ostanetes_uchastnikom_obschih_spiskov}}.",
          "You will remain a member of shared lists.",
        ),
        r(
          "{{ru.istoriya_vesa_i_tsel_sohranyatsya}}.",
          "Your weight history and goal will be kept.",
        ),
      ][i];
      modal = h(
        "dialog.options",
        r(
          "{{ru.otklyuchit}} «" + data[i][1] + "»?",
          "Disable " + data[i][1] + "?",
        ),
        info(
          r(
            "{{ru.razdel_ischeznet_iz_menyu_i_s_ekrana}} «{{ru.segodnya}}». {{ru.dannye_sohranyatsya}}. ",
            "The section will disappear from the menu and Today. Your data will be kept. ",
          ) + explanation,
        ) +
          (s === 25
            ? info(
                r(
                  "{{ru.ne_udalos_otklyuchit_razdel}}.",
                  "Could not disable section.",
                ),
                true,
              )
            : "") +
          h("action.disable", s === 25 ? retry : off) +
          btn(cancel, "cancel"),
      );
    }
  } else
    switch (s) {
      case 3:
        body =
          title(
            r("{{ru.s_chego_nachnyom}}?", "Where would you like to start?"),
          ) +
          info(
            r(
              "{{ru.vyberite_primer_nazvanie_i_uprazhneniya_mo}}.",
              "Choose an example. You can change its name and exercises.",
            ),
          ) +
          task(
            0,
            morning,
            r("5 {{ru.minut}} · 4 {{ru.uprazhneniya}}", "5 min · 4 exercises"),
            "Activity",
          ) +
          task(
            0,
            r("{{ru.vorkaut}}", "Workout"),
            r("30 {{ru.minut}} · 6 {{ru.uprazhnenij}}", "30 min · 6 exercises"),
          ) +
          task(
            0,
            tennis,
            r("45 {{ru.minut}} · 8 {{ru.uprazhnenij}}", "45 min · 8 exercises"),
          ) +
          btn(skip);
        break;
      case 4:
        body =
          title(r("{{ru.kogda_zanimat_sya}}?", "When will you train?")) +
          field("name", r("{{ru.nazvanie}}", "Name"), tennis) +
          info(r("{{ru.dni_nedeli}}", "Days of the week")) +
          h(
            "week.days",
            en ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] : undefined,
          ) +
          field(
            "date",
            r("{{ru.data_nachala}}", "Start date"),
            r("21.12.2026", "Dec 21, 2026"),
          ) +
          start(save) +
          btn(skip);
        break;
      case 5:
        body =
          h(
            "summary.MovieNight",
            r("{{ru.pervyj_kinospisok}}", "Your first watchlist"),
            r(
              "{{ru.sozdajte_svoj_spisok_ili_dozhdites_priglas}}.",
              "Create your own list or wait for an invitation to a shared one.",
            ),
          ) +
          field("list", r("{{ru.nazvanie_spiska}}", "List name"), club) +
          start(r("{{ru.sozdat_spisok}}", "Create list")) +
          btn(
            r("{{ru.zhdat_priglasheniya}}", "Wait for an invitation"),
            "wait",
          ) +
          btn(skip);
        break;
      case 6:
        body =
          h(
            "summary.MovieNight",
            r("{{ru.poka_net_spiskov}}", "No lists yet"),
            r(
              "{{ru.priglashenie_poyavitsya_na_ekrane}} «{{ru.segodnya}}».",
              "Invitations will appear on Today.",
            ),
          ) + start(r("{{ru.sozdat_spisok}}", "Create list"));
        break;
      case 7:
      case 8:
      case 20:
      case 21:
      case 22:
        body =
          title(
            s === 8
              ? r("{{ru.ves_pered_zanyatiem}}", "Pre-workout weight")
              : r("{{ru.zapishite_ves}}", "Log your weight"),
          ) +
          field(
            "weight",
            weight,
            s === 20 ? "0" : r("72,4", "72.4"),
            s === 20,
          ) +
          (s === 20
            ? info(
                r(
                  "{{ru.ves_dolzhen_byt_bol_she_nulya}}.",
                  "Weight must be greater than zero.",
                ),
                true,
              )
            : "") +
          (s === 8
            ? ""
            : field(
                "goal",
                r("{{ru.tsel_kg_neobyazatel_no}}", "Goal, kg · optional"),
              )) +
          (s === 21
            ? info(
                r(
                  "{{ru.ne_udalos_sohranit_vvedyonnye_dannye_ostal}}.",
                  "Could not save. Your entries are still here.",
                ),
                true,
              )
            : "") +
          (s === 22
            ? h("pending.health", r("{{ru.sohranyaem}}…", "Saving…"))
            : start(s === 21 ? retry : save)) +
          btn(skip);
        break;
      case 9:
        body =
          h(
            "notice.health",
            r(
              "{{ru.ves_sohranyon_zapis_vesa_avtomaticheski_vk}} «{{ru.zdorov_e}}».",
              "Weight saved. Logging your weight automatically enabled Health.",
            ),
          ) + task(0, tennis, r("{{ru.nachat_zanyatie}}", "Start session"));
        break;
      case 11:
        body =
          h(
            "summary.Inbox",
            r("{{ru.poka_net_zanyatij}}", "No sessions yet"),
            r(
              "{{ru.dobav_te_zanyatie_kogda_budete_gotovy}}.",
              "Add a session when you’re ready.",
            ),
          ) + start(r("{{ru.dobavit_zanyatie}}", "Add session"));
        break;
      case 14:
      case 24:
        body =
          title(
            s === 14
              ? r("{{ru.moi_zanyatiya}}", "My sessions")
              : r("{{ru.zanyatie_dobavleno}}", "Session added"),
          ) +
          task(0, tennis, schedule) +
          (s === 14
            ? task(0, morning, r("{{ru.kazhdyj_den}}", "Every day"))
            : "");
        break;
      case 23:
        body =
          title(club) +
          info(
            r(
              "{{ru.spisok_sozdan_dobav_te_pervyj_fil_m}}.",
              "List created. Add your first movie.",
            ),
          ) +
          start(r("{{ru.dobavit_fil_m}}", "Add movie"));
    }
  main.innerHTML =
    h(
      "bar." + (cat ? "compact" : "section"),
      cat ? catalog : data[section][1],
      r("{{ru.nazad}}", "Back"),
      r("{{ru.zakryt}}", "Close"),
      r("{{ru.profil}}", "Profile"),
      r("{{ru.tema2}}", "Theme"),
    ) +
    '<div id="content"><div class="stack">' +
    body +
    "</div></div>" +
    modal;
  if (modal) {
    const d = document.querySelector("dialog");
    d.showModal();
    d.querySelector("h1").focus();
  }
  if (q.has("pick")) {
    const script = document.createElement("script");
    script.src = "../select.js";
    document.body.append(script);
  }
})();
