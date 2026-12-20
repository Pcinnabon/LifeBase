(() => {
  const h = DS.home;
  function add(key, title, fn, sheet = 10) {
    library[key] = [
      sheet,
      title,
      (...args) => fn(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ];
  }
  add(
    "bar.catalog",
    "{{ru.razdely_vkladki}}",
    (a = "{{ru.segodnya}}", b = "{{ru.razdely}}") =>
      '<nav class="hm-bottom">' +
      h("tab.default", a) +
      h("tab.active", b, "Inbox") +
      "</nav>",
    6,
  );
  add(
    "notice.health",
    "{{ru.zdorov_e_vklyuchenie}}",
    (text = "{{ru.zapis_vesa_avtomaticheski_vklyuchaet}} «{{ru.zdorov_e}}».") =>
      '<aside role="status" class="health sc-note">' + text + "</aside>",
    8,
  );
  add(
    "pending.health",
    "{{ru.zdorov_e_sohranenie}}",
    (label = "{{ru.sohranyaem}}…") =>
      '<button class="sc-start health" id="next" disabled aria-busy="true">' +
      label +
      "</button>",
    8,
  );
  add(
    "action.disable",
    "{{ru.otklyuchit}}",
    (label = "{{ru.otklyuchit}}") =>
      '<button id="disableSection" class="primary">' + label + "</button>",
    2,
  );
  for (const [tone, glyph, name] of [
    ["workouts", "Dumbbell", "{{ru.trenirovki2}}"],
    ["watchlist", "Clapperboard", "{{ru.fil_my}}"],
    ["health", "Activity", "{{ru.zdorov_e}}"],
  ]) {
    add(
      "start." + tone,
      name + " · {{ru.osnovnoe_dejstvie}}",
      (label = "{{ru.vklyuchit}}", id = "enable" + tone) =>
        '<button class="sc-start ' +
        tone +
        '" id="' +
        id +
        '">' +
        label +
        "</button>",
      2,
    );
    for (const mode of ["enabled", "available", "resume"]) {
      add(
        mode + "." + tone,
        name + " · " + mode,
        (
          title = name,
          detail = "{{ru.otkryt_razdel}}",
          action = "{{ru.vklyuchit}}",
          more = "{{ru.otklyuchit}}",
        ) => {
          const available = mode === "available";
          const tag = available ? "div" : "button";
          return (
            '<article class="sc-card ' +
            tone +
            '"><' +
            tag +
            ' class="hm-item" id="open' +
            tone +
            '"><i>' +
            art[glyph] +
            "</i><span>" +
            title +
            "<small>" +
            detail +
            "</small></span></" +
            tag +
            ">" +
            (available
              ? h("start." + tone, action)
              : DS.button(
                  "off" + tone,
                  art.Ellipsis,
                  "icon",
                  more + " · " + title,
                )) +
            "</article>"
          );
        },
      );
    }
  }
  add(
    "week.days",
    "{{ru.dni_zanyatij}}",
    (
      days = [
        "{{ru.pn}}",
        "{{ru.vt}}",
        "{{ru.sr}}",
        "{{ru.cht}}",
        "{{ru.pt}}",
        "{{ru.sb}}",
        "{{ru.vs}}",
      ],
    ) =>
      '<div class="sc-days">' +
      days
        .map((d, i) => DS.option("day" + i, d, [0, 2, 4].includes(i)))
        .join("") +
      "</div>",
    2,
  );
})();
library["summary.MovieNight"] = [
  8,
  "{{ru.pervyj_spisok}}",
  (a = "{{ru.pervyj_kinospisok}}", b = "{{ru.sozdajte_svoj_spisok}}") =>
    '<div class="hm-summary" data-ds="summary.MovieNight">' +
    drawHomeArt("MovieNight") +
    "<h2>" +
    a +
    "</h2><p>" +
    b +
    "</p></div>",
];

for (const [tone, glyph, title] of [
  ["health", "Activity", "{{ru.zdorov_e}}"],
  ["watchlist", "Clapperboard", "{{ru.fil_my}}"],
]) {
  library["menu." + tone] = [
    6,
    title + " · {{ru.aktivnyj_razdel}}",
    (label = title) =>
      '<button data-ds="menu.' +
      tone +
      '" class="hm-menu ' +
      tone +
      '" aria-current="page">' +
      art[glyph] +
      label +
      "</button>",
  ];
}
