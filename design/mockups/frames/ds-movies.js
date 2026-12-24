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
  const image = (name) => '<img alt="" src="' + DS.poster(name) + '">';
  const score = (n) =>
    n
      ? `--score:var(--rating-${n});--score-on:var(--on-rating-${n});--score-soft:var(--rating-${n}-container);--score-text:var(--on-rating-${n}-container)`
      : "";

  // A bookmark, play, pause and a tick stand for the four statuses everywhere.
  const marks = ["Bookmark", "Play", "Pause", "Check"];
  add(
    "list",
    "Киносписок",
    (
      name = "Кино по пятницам",
      members = "3 участника",
      counts = ["Хотим", "Смотрим", "Пауза", "Посмотрели"],
      nums = [2, 1, 1, 3],
      films = ["Шарада", "Объезд", "Генерал"],
    ) =>
      `<button class="cin-list" data-jump="W2.multiple"><span class="cin-fan">${[...films].reverse().map(image).join("")}</span><span><b>${name}</b><small>${members}</small><span class="cin-counts">${counts.map((c, i) => (nums[i] ? "<span><b>" + nums[i] + "</b> " + c.toLowerCase() + "</span>" : "")).join("")}</span></span>${art.ChevronRight}</button>`,
  );
  // A part of the film card: a white block of its own on a phone.
  add(
    "part",
    "Часть карточки",
    (content = h("note")) => '<section class="cin-part">' + content + "</section>",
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
    "loadingGrid",
    "Загрузка постеров",
    () =>
      '<div class="cin-films cin-grid cin-wait ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(9) +
      "</div>",
  );
  add(
    "loadingLists",
    "Загрузка списков",
    () =>
      '<div class="movie-cards cin-wait-lists ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(3) +
      "</div>",
  );
  for (const open of [false, true])
    add(
      open ? "filmOpen" : "film",
      open ? "Фильм открыт" : "Фильм в списке",
      (
        name = "Шарада",
        detail = "1963 · детектив",
        status = "Посмотрели",
        mark = 3,
        rating = "8,0",
        color = 8,
        ask = "",
        missing = false,
      ) =>
        `<button data-jump="W3" class="cin-film poster${open ? " open" : ""}" style="${score(color)}"><span class="shot">${missing ? art.Film : image(name)}${color ? `<strong>${rating}</strong>` : ""}</span><span><b>${name}</b><small>${detail}</small>${ask ? `<small class="status ask" data-jump="W2.rating">${art.Star}${ask}</small>` : `<small class="status">${art[marks[mark]]}${status}</small>`}</span></button>`,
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
      `<button data-jump="${to}" class="cin-film found"><span class="shot">${image(name)}</span><span><b>${name}</b><small>${detail}</small>${known ? '<small class="status">' + known + "</small>" : ""}</span>${known ? art.ChevronRight : art.Plus}</button>`,
  );
  add(
    "manual",
    "Ввести вручную",
    (name = "Ввести вручную", detail = "Если в поиске нет нужного") =>
      `<button data-jump="TITLE.add.invalid" class="cin-film manual"><span class="shot">${art.Pencil}</span><span><b>${name}</b><small>${detail}</small></span>${art.ChevronRight}</button>`,
  );
  // The poster touches the bar, what matters most lies on frosted glass over its lower edge.
  add(
    "cover",
    "Постер со статусом",
    (name = "Шарада", content = h("status")) =>
      '<div class="cin-cover">' +
      image(name) +
      '<div class="cin-glass">' +
      content +
      "</div></div>",
  );
  add(
    "about",
    "Название и описание",
    (name = "Шарада", detail = "Фильм · 1963 · детектив, комедия") =>
      '<div class="cin-about"><h2>' + name + "</h2><p>" + detail + "</p></div>",
  );
  // Where the members stopped. A tap opens the form with both numbers, the button at the
  // end marks the next episode at once.
  add(
    "progress",
    "Сезон и серия",
    (
      season = 2,
      episode = 4,
      words = ["Сезон", "Серия", "+1 серия"],
      readonly = false,
    ) =>
      '<div class="cin-progress"><button data-jump="TITLE.edit.series"><span>' +
      words[0] +
      "<b>" +
      season +
      "</b></span><span>" +
      words[1] +
      "<b>" +
      episode +
      "</b></span>" +
      (readonly ? "" : art.Pencil) +
      "</button>" +
      (readonly
        ? ""
        : DS.button("nextEpisode", words[2], "soft").replace(
            "<button",
            '<button data-jump="W3.episode"',
          )) +
      "</div>",
  );
  // The end of a page of posters: how many are shown and the way to the rest.
  add(
    "more",
    "Показать ещё",
    (shown = "Показано 50 из 120", label = "Показать ещё") =>
      '<div class="cin-more"><span>' +
      shown +
      "</span>" +
      DS.button("showMore", label, "soft") +
      "</div>",
  );
  // The film rated a moment ago: a tap goes back to fix its rating.
  add(
    "before",
    "Прошлая оценка",
    (name = "Шарада", value = 8, label = "Исправить") =>
      '<button class="cin-before" style="' +
      score(value) +
      '" data-jump="W2.rating.back">' +
      art.Undo +
      "<span>" +
      label +
      ": " +
      name +
      "</span><b>" +
      value +
      "</b></button>",
  );
  add(
    "status",
    "Статус",
    (names = ["Хотим", "Смотрим", "Пауза", "Посмотрели"], on = 3) =>
      '<div class="cin-status">' +
      names
        .map(
          (name, i) =>
            '<button aria-pressed="' + (i === on) + '">' + art[marks[i]] + name + "</button>",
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
      clear = "Сбросить",
    ) =>
      '<div class="cin-ratings"><div class="cin-mine"><b>' +
      title +
      "</b>" +
      (mine && clear ? DS.button("clearRating", clear, "ghost") : "") +
      "</div>" +
      DS.home("journey.correct", mine, "") +
      (average
        ? '<div class="cin-people">' +
          others
            .map(
              ([n, name, value]) =>
                `<span style="${score(value)}">${person(n)}<small>${name}</small><b>${value}</b></span>`,
            )
            .join("") +
          `<span><small>${average[0]}</small><b>${average[1]}</b></span></div>`
        : "") +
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
      ["Леди-призрак", "Северный экспресс", "Призрак оперы"],
    ) +
    h(
      "list",
      en ? "My movies" : "Мои фильмы",
      en ? "Only me" : "Только я",
      statuses(en, true),
      [5, 1, 0, 6],
      ["План 9", "Магазинчик ужасов", "Его девушка Пятница"],
    ) +
    "</div>";
  // The film card. The labels follow the status and the watched date closes the card.
  DS.filmName = (en, series) =>
    series
      ? en
        ? ["Northern Express", "Series · 2024 · mystery"]
        : ["Северный экспресс", "Сериал · 2024 · детектив"]
      : en
        ? ["Charade", "Film · 1963 · mystery, comedy"]
        : ["Шарада", "Фильм · 1963 · детектив, комедия"];
  // On a phone the bar already holds the name. Without a poster the statuses come first.
  DS.film = (
    en,
    state = "main",
    readonly = false,
    inBar = false,
    more = "",
    rated = true,
  ) => {
    const r = (ru, eng) => (en ? eng : ru);
    const series = state === "series" || state === "episode",
      clear = readonly ? "" : r("Сбросить", "Clear"),
      personal = state === "personal";
    const [name] = DS.filmName(en, series);
    const main =
      h("status", statuses(en, personal), series ? 1 : 3) +
      (series
        ? h(
            "progress",
            2,
            state === "episode" ? 5 : 4,
            [r("Сезон", "Season"), r("Серия", "Episode"), r("+1 серия", "+1 episode")],
            readonly,
          )
        : "");
    const html =
      (state === "missing" ? h("part", main) : h("cover", name, main)) +
      (inBar
        ? ""
        : '<div class="cin-result">' +
          h("about", ...DS.filmName(en, series)) +
          more +
          "</div>") +
      h(
        "part",
        personal
          ? h("ratings", r("Моя оценка", "My rating"), rated ? 9 : 0, [], null, clear)
          : h(
              "ratings",
              r("Моя оценка", "My rating"),
              rated ? 8 : 0,
              [
                [4, "@lena_k", 9],
                [5, "@dima_s", 7],
              ],
              [r("Средняя", "Average"), "8"],
              clear,
            ),
      ) +
      h(
        "part",
        h(
          "labels",
          personal
            ? [[r("Пересмотреть", "Rewatch"), "purple"]]
            : [
                [r("На вечер", "Movie night"), "red"],
                [r("С семьёй", "Family"), "teal"],
              ],
        ) +
          h(
            "note",
            r("Заметка", "Note"),
            r(
              "Смотреть с хорошим звуком, саундтрек отдельный восторг.",
              "Watch with good speakers. The soundtrack is a treat.",
            ),
          ) +
          "<p>" +
          r("Оригинальное название: ", "Original title: ") +
          (series ? "Northern Express" : "Charade") +
          (series
            ? ""
            : "<br>" +
              r("Посмотрели 14 июня 2027", "Watched on June 14, 2027")) +
          "</p>" +
          (readonly
            ? ""
            : DS.button(
                "editFilm",
                art.Pencil + r("Изменить", "Edit"),
                "soft",
              ).replace(
                "<button",
                '<button data-jump="' +
                  (series ? "TITLE.edit.series" : "TITLE.edit") +
                  '"',
              )),
      );
    return '<div class="cin-panel">' + html + "</div>";
  };
})();
