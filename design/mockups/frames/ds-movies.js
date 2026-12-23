(() => {
  const add = (key, title, fn) =>
    (library["cinema." + key] = [
      6,
      title,
      (...args) =>
        fn(...args).replace(/^<(\w+)/, '<$1 data-ds="cinema.' + key + '"'),
    ]);
  const h = (key, ...args) => DS.home("cinema." + key, ...args);
  const person = (n) =>
    '<img alt="" src="../../../web/public/avatars/avatar_0' + n + '.svg">';
  const poster = (missing) =>
    missing ? art.Film : '<img alt="" src="../poster.svg">';
  const score = (n) =>
    n
      ? `--score:var(--rating-${n});--score-soft:var(--rating-${n}-container);--score-text:var(--on-rating-${n}-container)`
      : "";

  add(
    "quick",
    "Быстрая оценка",
    (text = "Оценить") =>
      '<button class="cin-quick" data-jump="W2.rating">' +
      art.Star +
      text +
      "</button>",
  );
  add(
    "list",
    "Киносписок",
    (
      name = "Кино по пятницам",
      members = "3 участника",
      counts = ["Хотим", "Смотрим", "Пауза", "Посмотрели"],
      nums = [2, 1, 1, 3],
      n = 3,
    ) =>
      `<button class="cin-list" data-jump="W2.multiple"><span class="cin-faces">${Array.from({ length: n }, (_, i) => person(3 + i)).join("")}</span><b>${name}</b><small>${members}</small><span class="cin-counts">${counts.map((c, i) => "<span><b>" + nums[i] + "</b>" + c + "</span>").join("")}</span></button>`,
  );
  add(
    "block",
    "Группа параметров",
    (title = "Жанры", content = "Комедия") =>
      `<section class="cin-block"><b>${title}</b><div>${content}</div></section>`,
  );
  add(
    "loading",
    "Загрузка фильмов",
    () =>
      '<div class="cin-films cin-wait ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(5) +
      "</div>",
  );
  add(
    "loadingLists",
    "Загрузка списков",
    () =>
      '<div class="movie-cards ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(3) +
      "</div>",
  );
  for (const open of [false, true])
    add(
      open ? "filmOpen" : "film",
      open ? "Фильм открыт" : "Фильм в списке",
      (
        name = "Шарада",
        detail = "Фильм · 1963 · детектив",
        status = "Смотрим",
        rating = "8,5",
        color = 9,
        missing = false,
      ) =>
        `<button data-jump="W3" class="cin-film${open ? " open" : ""}" style="${score(color)}"><span class="shot">${poster(missing)}</span><span><b>${name}</b><small>${detail}</small><small class="status">${status}</small></span><strong>${rating}</strong></button>`,
    );
  // A search result: the title is added with one tap or opens if the list has it already.
  add(
    "found",
    "Фильм в поиске",
    (
      name = "Леди-призрак",
      detail = "Фильм · 1944 · нуар",
      to = "TITLE.add.preview",
      known = "",
    ) =>
      `<button data-jump="${to}" class="cin-film found"><span class="shot">${poster()}</span><span><b>${name}</b><small>${detail}</small>${known ? '<small class="status">' + known + "</small>" : ""}</span>${known ? art.ChevronRight : art.Plus}</button>`,
  );
  add(
    "manual",
    "Ввести вручную",
    (name = "Ввести вручную", detail = "Если в поиске нет нужного") =>
      `<button data-jump="TITLE.add.invalid" class="cin-film manual"><span class="shot">${art.Pencil}</span><span><b>${name}</b><small>${detail}</small></span>${art.ChevronRight}</button>`,
  );
  add(
    "cover",
    "Кадр фильма",
    (missing = false) => '<div class="cin-cover">' + poster(missing) + "</div>",
  );
  add(
    "about",
    "Название и описание",
    (name = "Шарада", detail = "Фильм · 1963 · детектив, комедия") =>
      '<div class="cin-about"><h2>' + name + "</h2><p>" + detail + "</p></div>",
  );
  add(
    "status",
    "Статус",
    (names = ["Хотим", "Смотрим", "Пауза", "Посмотрели"], on = 1) =>
      '<div class="cin-status">' +
      names
        .map(
          (name, i) =>
            '<button aria-pressed="' + (i === on) + '">' + name + "</button>",
        )
        .join("") +
      "</div>",
  );
  add(
    "labels",
    "Метки фильма",
    (labels = [["На вечер", "red"]]) =>
      '<div class="cin-labels">' +
      labels
        .map(
          ([name, color]) =>
            `<span style="background:var(--label-${color}-container);color:var(--on-label-${color}-container)">${name}</span>`,
        )
        .join("") +
      "</div>",
  );
  add(
    "ratings",
    "Оценки",
    (
      title = "Моя оценка",
      mine = 8,
      others = [[4, "@lena_k", 9]],
      average = ["Средняя", "8,5"],
    ) =>
      '<div class="cin-ratings"><b>' +
      title +
      "</b>" +
      DS.home("journey.correct", mine, "") +
      others
        .map(
          ([n, name, value]) =>
            `<div style="${score(value)}">${person(n)}${name}<b class="score">${value}</b></div>`,
        )
        .join("") +
      (average ? `<div>${average[0]}<b>${average[1]}</b></div>` : "") +
      "</div>",
  );
  add(
    "note",
    "Заметка",
    (title = "Заметка", text = "Саундтрек отдельный восторг.") =>
      '<div class="cin-about"><b>' + title + "</b><p>" + text + "</p></div>",
  );

  const statuses = (en, personal) =>
    en
      ? ["Want", "Watching", "Paused", "Watched"]
      : personal
        ? ["Хочу", "Смотрю", "Пауза", "Посмотрел"]
        : ["Хотим", "Смотрим", "Пауза", "Посмотрели"];
  DS.watchStatuses = statuses;
  // Shared by the list board and by the dialogs that open over it.
  DS.watchlists = (en) =>
    '<div class="movie-cards">' +
    h(
      "list",
      en ? "Friday movie night" : "Кино по пятницам",
      en ? "3 members" : "3 участника",
      statuses(en),
    ) +
    h(
      "list",
      en ? "Family weekends" : "Семейные выходные",
      en ? "2 members" : "2 участника",
      statuses(en),
      [8, 2, 0, 12],
      2,
    ) +
    h(
      "list",
      en ? "My movies" : "Мои фильмы",
      en ? "Only me" : "Только я",
      statuses(en, true),
      [5, 1, 0, 6],
      1,
    ) +
    "</div>";
  // The film card. The labels follow the status and the watched date closes the card.
  DS.film = (en, state = "main", readonly = false) => {
    const r = (ru, eng) => (en ? eng : ru);
    const series = state === "series",
      personal = state === "personal";
    const html =
      h("cover", state === "missing") +
      h(
        "about",
        series
          ? r("Северный экспресс", "Northern Express")
          : r("Шарада", "Charade"),
        series
          ? r("Сериал · 2024 · Сезон 2, серия 4", "Series · 2024 · S2 E4")
          : r(
              "Фильм · 1963 · детектив, комедия",
              "Film · 1963 · mystery, comedy",
            ),
      ) +
      h("status", statuses(en, personal), series ? 1 : 3) +
      h(
        "labels",
        personal
          ? [[r("Пересмотреть", "Rewatch"), "purple"]]
          : [
              [r("На вечер", "Movie night"), "red"],
              [r("С семьёй", "Family"), "teal"],
            ],
      ) +
      (personal
        ? h("ratings", r("Моя оценка", "My rating"), 9, [], null)
        : h(
            "ratings",
            r("Моя оценка", "My rating"),
            8,
            [
              [4, "@lena_k", 9],
              [5, "@dima_s", 7],
            ],
            [r("Средняя", "Average"), "8"],
          )) +
      h(
        "note",
        r("Заметка", "Note"),
        r(
          "Смотреть с хорошим звуком, саундтрек отдельный восторг.",
          "Watch with good speakers. The soundtrack is a treat.",
        ),
      ) +
      (readonly
        ? ""
        : DS.button(
            "editFilm",
            art.Pencil + r("Изменить", "Edit"),
            "soft",
          ).replace(
            "<button",
            '<button data-jump="' +
              (series ? "TITLE.edit.error" : "TITLE.edit") +
              '"',
          )) +
      (series
        ? ""
        : "<p>" +
          r("Посмотрели 14 июня 2027", "Watched on June 14, 2027") +
          "</p>");
    return '<div class="cin-panel">' + html + "</div>";
  };
})();
