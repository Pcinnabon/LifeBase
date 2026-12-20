// Shared static mockup templates. IDs are stable links into the 9.10 component library.
const DS = {
  button: (id, text, variant = "icon", label = "") =>
    `<button data-ds="button.${variant}" id="${id}" class="${variant}" ${label ? 'aria-label="' + label + '"' : ""}>${text}</button>`,
  field: (id, label, max) =>
    `<label data-ds="input">${label}<input id="${id}" maxlength="${max}" autocomplete="off" aria-describedby="${id}Hint"></label>`,
  option: (id, label, on) =>
    `<button data-ds="choices.${on ? "selected" : "default"}" id="${id}" aria-pressed="${on}">${label}</button>`,
  progress: (current, total = 3) =>
    '<div class="progress" data-ds="progress">' +
    Array.from(
      { length: total },
      (_, i) => '<b class="' + (i <= current ? "active" : "") + '"></b>',
    ).join("") +
    "</div>",
  card: (id, k, icon, title, detail, on, busy = false) =>
    `<div data-ds="card.${on ? "selected" : "default"}" role="checkbox" tabindex="${busy ? -1 : 0}" class="card" id="${id}" aria-checked="${on}" style="--accent:var(--${k});--ink:var(--on-${k})"><i>${icon}</i><div><b>${title}</b><p>${detail}</p></div><span class="box">${on ? art.Check : ""}</span></div>`,
  dialog: (title, description, primary, secondary) =>
    `<dialog data-ds="dialog" aria-labelledby="question"><h1 id="question" tabindex="-1" autofocus>${title}</h1><p>${description}</p>${primary}${secondary}</dialog>`,
  brand: () =>
    '<strong data-ds="brand"><img src="../../../web/public/favicon.svg" width="28" height="28" alt="">LifeBase</strong>',
  illustration: (theme) =>
    '<figure data-ds="illustration">' + data[theme][0] + "</figure>",
  notice: (text) => '<aside data-ds="notice">' + text + "</aside>",
  link: (url, text) =>
    '<a data-ds="button.primary" class="primary" href="' +
    url +
    '">' +
    text +
    art.ArrowRight +
    "</a>",
};
const library = {
  "button.primary": [
    2,
    "{{ru.osnovnaya}}",
    () => DS.button("primary", "{{ru.dalee}}" + art.ArrowRight, "primary"),
  ],
  "button.soft": [
    2,
    "{{ru.vtorichnaya}}",
    () => DS.button("secondary", "{{ru.vyjti}}", "soft"),
  ],
  "button.icon": [
    6,
    "{{ru.dejstvie_bez_fona}}",
    () => DS.button("previous", art.ArrowLeft, "icon", "{{ru.nazad}}"),
  ],
  "button.disabled": [
    2,
    "{{ru.nedostupna}}",
    () =>
      DS.button("disabled", "{{ru.dalee}}", "primary").replace(
        "<button",
        "<button disabled",
      ),
  ],
  "button.pending": [
    8,
    "{{ru.ozhidanie}}",
    () =>
      DS.button("pending", "{{ru.sohranyaem}}…", "primary").replace(
        "<button",
        '<button disabled aria-busy="true"',
      ),
  ],
  input: [
    2,
    "{{ru.pole_s_vnutrennej_podpis_yu}}",
    () =>
      DS.field("sample", "{{ru.imya2}}", 100).replace(
        "<input",
        '<input value="Alex"',
      ),
  ],
  "input.invalid": [
    8,
    "{{ru.oshibka_vvoda}}",
    () =>
      DS.field("invalid", "{{ru.niknejm2}}", 30).replace(
        "<input",
        '<input value="a!" aria-invalid="true"',
      ),
  ],
  "choices.selected": [
    9,
    "{{ru.vybrano}}",
    () =>
      '<div class="group">' +
      DS.option("language", "{{ru.russkij}}" + art.Check, true) +
      "</div>",
  ],
  "choices.default": [
    9,
    "{{ru.bez_vybora}}",
    () =>
      '<div class="group">' +
      DS.option("language2", "English", false) +
      "</div>",
  ],
  progress: [0, "{{ru.shagi_nastrojki}}", () => DS.progress(1)],
  "card.selected": [
    10,
    "{{ru.razdel_vklyuchyon}}",
    () =>
      DS.card(
        "sample1",
        "watchlist",
        art.Clapperboard,
        "{{ru.kinospiski}}",
        "{{ru.fil_my_i_serialy}}",
        true,
      ),
  ],
  "card.default": [
    10,
    "{{ru.razdel_vyklyuchen}}",
    () =>
      DS.card(
        "sample2",
        "workouts",
        art.Dumbbell,
        "{{ru.trenirovki2}}",
        "{{ru.programmy_i_praktiki}}",
        false,
      ),
  ],
  dialog: [
    4,
    "{{ru.podtverzhdenie}}",
    () =>
      DS.dialog(
        "{{ru.vyjti_iz_akkaunta}}?",
        "{{ru.chernovik_budet_udalyon}}.",
        DS.button("stay", "{{ru.ostat_sya}}", "primary"),
        DS.button("leave", "{{ru.vyjti}}", "soft"),
      )
        .replace("<dialog", "<dialog open")
        .replace(" autofocus", ""),
  ],
  brand: [0, "{{ru.logotip}}", () => "<header>" + DS.brand() + "</header>"],
  illustration: [
    7,
    "{{ru.vhod_i_zavershenie}}",
    () => DS.illustration(document.documentElement.className || "light"),
  ],
  notice: [
    8,
    "{{ru.uvedomlenie}}",
    () => DS.notice("{{ru.prodolzhaem_s_mesta_ostanovki}}."),
  ],
  "text.title": [0, "{{ru.zagolovok}}", () => "<h1>{{ru.yazyk_i_tema}}</h1>"],
  "text.body": [
    0,
    "{{ru.tekst}}",
    () => "<p>{{ru.imya_vidyat_uchastniki_obschih_spiskov}}.</p>",
  ],
  "text.success": [
    1,
    "{{ru.podtverzhdenie}}",
    () => '<p class="good">{{ru.etot_niknejm_svoboden}}.</p>',
  ],
  "text.error": [
    8,
    "{{ru.oshibka}}",
    () => '<p class="bad">{{ru.etot_niknejm_zanyat}}.</p>',
  ],
};
