// Shared variants and their live catalogue examples.
DS.home = (key, ...args) => library[key][2](...args);
(() => {
  const add = (key, title, fn, sheet = 6) =>
    (library[key] = [
      sheet,
      title,
      (...args) => fn(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ]);
  const h = DS.home,
    icon = (key, label) => DS.button("h" + key, art[key], "icon", label);
  for (const active of [true, false]) {
    const state = active ? "active" : "default";
    add(
      "menu." + state,
      "{{ru.razdel_menyu}}",
      (name = "{{ru.segodnya}}", symbol = "House") =>
        `<button class="hm-menu" aria-current="${active ? "page" : "false"}">${art[symbol]}${name}</button>`,
    );
    add(
      "tab." + state,
      "{{ru.nizhnyaya_vkladka}}",
      (name = "{{ru.segodnya}}", symbol = "House") =>
        `<button class="hm-tab" aria-label="${name}" aria-current="${active ? "page" : "false"}">${art[symbol]}</button>`,
    );
  }
  add(
    "bar.bottom",
    "{{ru.nizhnyaya_panel}}",
    (home = "{{ru.segodnya}}", sections = "{{ru.razdely}}") =>
      '<nav class="hm-bottom">' +
      h("tab.active", home) +
      h("tab.default", sections, "Inbox") +
      "</nav>",
  );
  add(
    "profile.avatar",
    "{{ru.profil}}",
    (label = "{{ru.profil}}") =>
      '<button class="hm-avatar" aria-label="' +
      label +
      '">' +
      art.UserRound +
      "</button>",
  );
  for (const type of [
    "workouts",
    "watchlist",
    "health",
    "compact",
    "section",
  ]) {
    add(
      "bar." + type,
      "{{ru.shapka}} · " + type,
      (
        title = "{{ru.segodnya}}",
        back = "{{ru.nazad}}",
        close = "{{ru.zakryt}}",
        profile = "{{ru.profil}}",
        theme = "{{ru.tema2}}",
        dark = document.documentElement.className === "dark",
      ) =>
        '<header class="hm-bar ' +
        (["compact", "section"].includes(type) ? "" : "expanded ") +
        type +
        '">' +
        (type === "section" ? icon("ArrowLeft", back) : "") +
        "<h1>" +
        title +
        "</h1>" +
        (type === "section"
          ? icon("X", close)
          : '<div class="hm-theme">' +
            icon(dark ? "Sun" : "Moon", theme) +
            "</div>" +
            h("profile.avatar", profile)) +
        "</header>",
    );
  }
  add(
    "menu.workouts",
    "{{ru.aktivnyj_razdel_trenirovok}}",
    (name = "{{ru.trenirovki2}}") =>
      '<button class="hm-menu workouts" aria-current="page">' +
      art.Dumbbell +
      name +
      "</button>",
  );
  add(
    "notice.workouts",
    "{{ru.trenirovki_podtverzhdenie}}",
    (text = "{{ru.poryadok_sohranyon}}") =>
      '<aside class="workouts">' + text + "</aside>",
    8,
  );
  add(
    "action.save",
    "{{ru.trenirovki_sohranit}}",
    (text = "{{ru.sohranit}}", id = "save") =>
      '<button class="hm-save workouts" id="' + id + '">' + text + "</button>",
    2,
  );
  add(
    "action.cancel",
    "{{ru.trenirovki_otmenit}}",
    (text = "{{ru.otmena}}", id = "cancel") =>
      '<button class="hm-cancel workouts" id="' +
      id +
      '">' +
      text +
      "</button>",
    2,
  );
  add(
    "poster.film",
    "{{ru.poster_fil_m}}",
    (name = "{{ru.dal_nij_bereg}}") =>
      '<span class="hm-poster" aria-hidden="true">' + name + "</span>",
    10,
  );
  add(
    "hero.film",
    "{{ru.prodolzhit_prosmotr_fil_m}}",
    (
      category = "{{ru.prodolzhim_prosmotr}}?",
      title = "{{ru.dal_nij_bereg}}",
      detail = "{{ru.fil_m}} · 2025",
      action = "{{ru.otkryt}}",
    ) =>
      '<div class="hm-hero watchlist"><div class="hm-film">' +
      h("poster.film", title) +
      '<div><div class="hm-category">' +
      art.Clapperboard +
      category +
      "</div><h2>" +
      title +
      "</h2><p>" +
      detail +
      '</p></div></div><div class="hm-actions">' +
      h("action.watchlist", action, "film") +
      "</div></div>",
    10,
  );
  for (const tone of ["workouts", "watchlist", "health", "primary"]) {
    const name = {
      workouts: "{{ru.trenirovki2}}",
      watchlist: "{{ru.kinospiski}}",
      health: "{{ru.zdorov_e}}",
      primary: "{{ru.priglashenie}}",
    }[tone];
    const symbol = {
      workouts: "Dumbbell",
      watchlist: "Clapperboard",
      health: "Scale",
      primary: "Mail",
    }[tone];
    add(
      "task." + tone,
      name,
      (title = name, detail = "{{ru.otkryt}}", glyph = symbol) =>
        `<button class="hm-item ${tone}"><i>${art[glyph]}</i><span>${title}<small>${detail}</small></span>${art.ChevronRight}</button>`,
      10,
    );
    for (const inverted of [false, true]) {
      const key = "action." + tone + (inverted ? "Soft" : "");
      add(
        key,
        name + " · {{ru.dejstvie}}",
        (
          label = tone === "workouts" && inverted
            ? "{{ru.propustit}}"
            : "{{ru.nachat}}",
          id = "example" + key,
        ) =>
          `<button id="${id}" class="hm-action ${tone} ${inverted ? "softTone" : ""}">${label}</button>`,
        2,
      );
    }
    for (const skippable of tone === "workouts" ? [true, false] : [false])
      add(
        "hero." + tone + (skippable ? "Plan" : ""),
        name + " · {{ru.glavnaya_zadacha}}",
        (
          category = name,
          title = "{{ru.zadacha_na_segodnya}}",
          detail = "{{ru.podrobnosti}}",
          action = "{{ru.otkryt}}",
          skip = skippable ? "{{ru.propustit}}" : "",
          more = "{{ru.eschyo}}",
          glyph = symbol,
        ) =>
          `<div class="hm-hero ${tone}"><div class="hm-category">${art[glyph]}${category}${skip ? '<div class="hm-more">' + icon("Ellipsis", more) + "</div>" : ""}</div><h2>${title}</h2><p>${detail}</p><div class="hm-actions">${h("action." + tone, action, "go")}${skip ? h("action." + tone + "Soft", skip, "skip") : ""}</div></div>`,
        10,
      );
  }
  add(
    "group.title",
    "{{ru.zagolovok_gruppy}}",
    (title = "{{ru.sobytiya}}") => '<h2 class="hm-title">' + title + "</h2>",
    0,
  );
  for (const glyph of [
    "ListPlus",
    "Star",
    "CircleCheck",
    "Play",
    "CheckCheck",
  ]) {
    add(
      "event." + glyph,
      "{{ru.lenta}} · " + glyph,
      (
        title = "{{ru.dal_nij_bereg}}",
        detail = "{{ru.dobavleno_v_spisok}}",
        time = "12:30",
      ) =>
        `<button class="hm-event watchlist"><i>${art[glyph]}</i><span>${title}<small>${detail}</small></span><time>${time}</time></button>`,
      10,
    );
  }
  add(
    "sort.disabled",
    "{{ru.nedostupnoe_peremeschenie}}",
    (k = "ChevronUp", label = "{{ru.vyshe}}", id = "disabledMove") =>
      DS.button(id, art[k], "icon", label).replace(
        'data-ds="button.icon"',
        "disabled",
      ),
    10,
  );
  for (const mode of ["first", "middle", "last", "drag"]) {
    add(
      "sort." + mode,
      "{{ru.poryadok}} · " + mode,
      (
        title = "{{ru.silovaya}}",
        detail = "{{ru.programma}}",
        up = "{{ru.vyshe}}",
        down = "{{ru.nizhe}}",
        move = "{{ru.peretaschit}}",
      ) =>
        `<div class="hm-sort workouts ${mode}"><span aria-label="${move}" role="img">${art.GripVertical}</span><b>${title}<small>${detail}</small></b>${["ChevronUp", "ChevronDown"].map((k, i) => (mode === (i ? "last" : "first") ? h("sort.disabled", k, (i ? down : up) + " · " + title, mode + k) : DS.button(mode + k, art[k], "icon", (i ? down : up) + " · " + title))).join("")}</div>`,
      10,
    );
  }
  for (const glyph of ["CircleCheck", "CircleAlert", "Inbox", "WifiOff"]) {
    add(
      "summary." + glyph,
      "{{ru.svodka}} · " + glyph,
      (title = "{{ru.na_segodnya_vsyo}}", detail = "{{ru.zadach_net}}") =>
        `<div class="hm-summary">${drawHomeArt(glyph)}<h2>${title}</h2><p>${detail}</p></div>`,
      8,
    );
  }
  add(
    "summary.line",
    "{{ru.zavtra}}",
    (title = "{{ru.zaryadka}}", n = 1) =>
      '<div class="hm-line workouts"><b>' + n + "</b>" + title + "</div>",
    8,
  );
  add(
    "task.loading",
    "{{ru.zagruzka}}",
    () => '<div class="hm-load" aria-busy="true"><div></div><div></div></div>',
    8,
  );
  add(
    "dialog.options",
    "{{ru.vybor_dejstviya}}",
    (
      title = "{{ru.vyberite_variant}}",
      buttons = DS.button("sampleoption", "{{ru.zakryt}}", "soft"),
    ) =>
      '<dialog aria-labelledby="question" ' +
      (location.pathname.endsWith("components.html") ? "open" : "") +
      '><h1 id="question" tabindex="-1">' +
      title +
      "</h1>" +
      buttons +
      "</dialog>",
    4,
  );
})();
