(() => {
  const q = new URLSearchParams(location.search),
    en = q.get("lang") === "en",
    r = (a, b) => (en ? b : a);
  document.documentElement.lang = en ? "en" : "ru";
  document.documentElement.className =
    q.get("theme") === "dark" ? "dark" : "light";
  const { base, state: s, id } = movieStates[Number(q.get("state")) || 0];
  const is = (...states) => states.includes(s);
  const phone = matchMedia("(max-width: 959px)").matches;
  const h = (key, ...args) => DS.home("cinema." + key, ...args);
  let n = 0;
  const link = (html, to) => html.replace(/^<(\w+)/, `<$1 data-jump="${to}"`);
  const btn = (text, to, v = "primary") =>
    link(DS.button("movie" + n++, text, v), to);
  const add = r("Добавить", "Add"),
    all = r("Все", "All"),
    filterName = r("Фильтры", "Filters"),
    find = r("Поиск в списке", "Search watchlist"),
    remove = r("Удалить", "Remove");
  const message = (title, detail, action, to, image) =>
    DS.home("moment", title, "", detail, image) + btn(action, to);
  const failed = (to) =>
    message(
      r("Не удалось загрузить", "Couldn’t load"),
      r("Попробуйте ещё раз.", "Try again in a moment."),
      r("Повторить", "Try again"),
      to,
      "CircleAlert",
    );
  const saved = is("offline")
    ? DS.home(
        "offline",
        r("Нет сети", "You’re offline"),
        r("Показана сохранённая копия", "This is a saved copy"),
        r("Обновить", "Refresh"),
      )
    : "";
  const personal = is("personal"),
    deleting = base === "TITLE.delete",
    detail = base === "W3" || deleting,
    rating = s.startsWith("rating"),
    lists = base === "W1",
    filters = base === "WL.filters",
    empty = is("empty") && base === "W2",
    browsing = !lists && !empty && !is("loading", "error");
  const statuses = DS.watchStatuses(en, personal);
  // Title, year and genre, status, average
  const film = (ru, eng, about, aboutEn, status, average = 0, place = "") => ({
    name: r(ru, eng),
    about: r(about, aboutEn),
    comedy: aboutEn.includes("comedy"),
    status,
    average,
    [place]: true,
  });
  const films = [
    film("Шарада", "Charade", "1963 · детектив", "1963 · mystery", ...(is("wanted", "plan", "planned") ? [0, 0] : [3, 8]), "first"),
    film(
      "Призрак оперы",
      "The Phantom of the Opera",
      "1925 · ужасы",
      "1925 · horror",
      1,
      6.5,
    ),
    film("Объезд", "Detour", "1945 · нуар", "1945 · noir", 0),
    film(
      "Магазинчик ужасов",
      "The Little Shop of Horrors",
      "1960 · комедия",
      "1960 · comedy",
      0,
    ),
    film("Генерал", "The General", "1926 · комедия", "1926 · comedy", 3, 9.5),
    film(
      "Его девушка Пятница",
      "His Girl Friday",
      "1940 · комедия",
      "1940 · comedy",
      2,
      3.5,
    ),
    film(
      "План 9 из открытого космоса",
      "Plan 9 from Outer Space",
      "1957 · фантастика",
      "1957 · science fiction",
      3,
      5,
      "last",
    ),
  ];
  if (is("added"))
    films.unshift(
      film("Леди-призрак", "Phantom Lady", "1944 · нуар", "1944 · noir", 0),
    );
  if (is("long"))
    films[0].name = r(
      "Невероятные приключения путешественников на краю Вселенной",
      "The Extraordinary Adventures of Travellers at the Edge of the Universe",
    );
  // Watched, but without my rating yet. The other members have rated both.
  const unrated =
    base === "W2" && !is("rated", "offline")
      ? personal
        ? films.filter((f) => f.last)
        : films.filter((f) => f.first || f.last)
      : [];
  if (personal) Object.assign(films[0], { average: 9 });
  if (personal) films[6].average = 0;
  if (is("series", "episode"))
    Object.assign(films[0], {
      name: r("Северный экспресс", "Northern Express"),
      about: is("episode")
        ? r("Сезон 2, серия 5 · 2024", "S2 E5 · 2024")
        : r("Сезон 2, серия 4 · 2024", "S2 E4 · 2024"),
      status: 1,
    });
  const row = (f, open = false) =>
    h(
      open ? "filmOpen" : "film",
      f.name,
      f.about,
      statuses[f.status],
      f.status,
      f.average.toFixed(1).replace(".", en ? "." : ","),
      Math.round(f.average),
      unrated.includes(f) ? r("Оценить", "Rate") : "",
      is("missing") && f === films[0],
    );
  const bar = {
    tone: "watchlist",
    close: "H1",
    words: [r("Назад", "Back"), r("Закрыть", "Close"), r("Профиль", "Profile")],
  };
  const query = is("search")
    ? r("Генерал", "General")
    : is("none")
      ? r("Океан", "Ocean")
      : "";
  const icon = (key, glyph, label, to, cls = "") =>
    DS.barIcon(key, glyph, label, to).replace(
      'class="icon"',
      'class="icon ' + cls + '"',
    );
  const more =
    detail && browsing && !saved
      ? icon("remove", "Trash", remove, "TITLE.delete")
      : "";
  const watchlist = () => {
    const shown = is("search")
      ? [films[4]]
      : is("none")
        ? []
        : is("filtered")
          ? films.filter((f) => f.comedy)
          : films;
    const result = (left, right = "") =>
      '<div class="cin-result"><span>' + left + "</span>" + right + "</div>";
    const found = r("Найдено: ", "Results: ") + shown.length;
    const comedy = link(DS.chip(r("Комедия ×", "Comedy ×"), true), "W2");
    // The order and the filters are in one sheet behind the button in the bar.
    const line = is("search", "none", "filtered")
      ? result(found, is("filtered") ? comedy : "")
      : "";
    if (!shown.length)
      return (
        line +
        message(
          r("Ничего не найдено", "No matches"),
          r(
            "Измените запрос или сбросьте фильтры.",
            "Change your search or clear filters.",
          ),
          r("Сбросить", "Clear"),
          "W2",
          "Inbox",
        )
      );
    // A computer keeps a film open beside the list.
    const panel = !phone && !is("added", "search", "filtered", "long");
    const rows =
      line +
      shown.map((f, i) => row(f, panel && !i)).join("") +
      (is("more")
        ? h(
            "more",
            r("Показано 7 из 57", "7 of 57 shown"),
            r("Показать ещё", "Show more"),
          )
        : "");
    return panel
      ? '<div class="cin-split"><div class="cin-films cin-grid">' +
          rows +
          "</div>" +
          DS.film(en, s, is("offline"), false, more, !unrated.includes(films[0])) +
          "</div>"
      : '<div class="cin-films cin-grid">' + rows + "</div>";
  };
  let content = "",
    over = "",
    after = "";
  if (lists) {
    bar.title = r("Киносписки", "Watchlists");
    const create = r("Создать список", "Create watchlist");
    if (is("lost"))
      bar.offline = DS.home(
        "lost",
        r("Список «Вечер кино» недоступен", "Movie night is unavailable"),
        r(
          "Его удалили или закрыли вам доступ",
          "It was deleted or your access ended",
        ),
        r("Закрыть", "Close"),
        "W1",
      );
    content = is("loading")
      ? h("loadingLists")
      : is("error")
        ? failed("W1")
        : is("empty")
          ? message(
              r("Создайте первый список", "Create your first watchlist"),
              r(
                "Или откройте ссылку-приглашение от друга.",
                "Or open an invitation link from a friend.",
              ),
              create,
              "SHARE.list.new",
              "MovieNight",
            )
          : DS.watchlists(en) +
            (saved
              ? ""
              : phone
                ? '<div class="app-block">' + btn(create, "SHARE.list.new") + "</div>"
                : btn(create, "SHARE.list.new"));
  } else {
    bar.title = personal
      ? r("Мои фильмы", "My movies")
      : is("long")
        ? r(
            "Вечера классического кино для всей нашей большой компании",
            "Classic movie nights with the whole neighbourhood",
          )
        : r("Кино по пятницам", "Friday movie night");
    bar.sub = personal
      ? r("Только я", "Only me")
      : r("3 участника", "3 members");
    if (is("multiple", "scrolled")) bar.back = "W1";
    bar.large = true;
    const search = (cls) =>
      DS.home("bar.search", find, query, "W2.search").replace(
        'class="app-search"',
        'class="app-search ' + cls + '"',
      );
    const settings = icon(
      "settings",
      "Settings",
      r("Настройки списка", "Watchlist settings"),
      "SHARE.list",
    );
    bar.tools = settings;
    content = is("loading")
      ? h("loadingGrid")
      : is("error")
        ? failed(base)
        : empty
          ? message(
              r("Здесь пока нет фильмов", "No titles yet"),
              r(
                "Начните с фильма или сериала, который хочется посмотреть.",
                "Start with a film or series you want to watch.",
              ),
              r("Добавить фильм", "Add a title"),
              "TITLE.add.start",
              "Tickets",
            )
          : watchlist();
    if (browsing) {
      const count = (i) => films.filter((f) => f.status === i).length;
      bar.tabs = [
        [all, "W2", films.length],
        ...statuses.map((label, i) => [label, "W2", count(i)]),
      ];
      if (phone)
        bar.pinned = DS.home(
          "bar.filter",
          filterName,
          "WL.filters",
          is("filtered", "selected") ? 1 : 0,
        );
      bar.tools =
        icon("search", "Search", find, "W2.search", "phone") +
        search("desk") +
        DS.home("bar.action", "Filters", filterName, "WL.filters", false) +
        (saved ? "" : DS.home("bar.action", "Plus", add, "TITLE.add.start")) +
        settings;
      if (phone && query)
        Object.assign(bar, {
          back: "W2",
          tools: search("phone"),
          large: false,
        });
      if (!saved && !query && !detail) after = DS.home("fab", add, "TITLE.add.start");
    }
    if (detail && phone) {
      Object.assign(bar, {
        title: DS.filmName(en, is("series", "episode"))[0],
        sub: DS.filmName(en, is("series", "episode"))[1],
        back: "W2",
        tools: more,
      });
      delete bar.tabs;
      if (browsing) content = DS.film(en, s, !!saved, true);
    }
  }
  if (is("added"))
    over = DS.toast(
      r("«Леди-призрак» добавлен в список", "Phantom Lady added to the list"),
    );
  if (is("rated"))
    over = DS.toast(
      r("Все просмотренные фильмы оценены", "Every watched title is rated"),
    );
  if (is("episode"))
    over = DS.toast(
      r("Сезон 2, серия 5", "Season 2, episode 5"),
      { action: r("Отменить", "Undo"), to: "W3.series" },
    );
  if (is("planned"))
    over = DS.toast(r("В плане: завтра, 21:00", "In the plan: tomorrow, 21:00"));
  if (is("plan"))
    over = DS.home(
      "sheet",
      r("Когда посмотрим?", "When will we watch it?"),
      DS.home(
        "journey.choices",
        en
          ? ["Today", "Tomorrow", "On Saturday", "Another day"]
          : ["Сегодня", "Завтра", "В субботу", "Другой день"],
        [1],
      ) +
        DS.field("planStart", r("Начало, можно не указывать", "Start (optional)"), 5)
          .replace("<input", '<input readonly value="21:00"')
          .replace(/ aria-describedby="[^"]*"/, "") +
        btn(r("Поставить в план", "Put it into the plan"), "W3.planned"),
      bar.words[1],
    );
  if (filters) {
    const active = is("selected");
    const group = (title, labels, on = [], after = "") =>
      h(
        "block",
        title,
        labels
          .map((label, i) =>
            link(DS.chip(label, on.includes(i)), "WL.filters.selected"),
          )
          .join(""),
        after,
      );
    // Two rows of the twenty-seven. A chosen genre stands first, so it is always in sight.
    const genres = [
      r("Боевик", "Action"),
      r("Боевик и приключения", "Action & Adventure"),
      r("Вестерн", "Adventure"),
      r("Военный", "Animation"),
      r("Война и политика", "Crime"),
      r("Детектив", "Documentary"),
    ];
    if (active) genres.splice(0, genres.length, r("Комедия", "Comedy"), ...genres.slice(0, 4));
    over = DS.home(
      "sheet",
      r("Фильтры и сортировка", "Filters and sorting"),
      group(
        r("Порядок", "Sort by"),
        [
          r("Недавно добавленные", "Recently added"),
          r("Давно добавленные", "First added"),
          r("По названию", "Title"),
          r("По оценке", "Rating"),
          r("Новинки", "Newest releases"),
          r("Классика", "Oldest releases"),
          r("Недавно просмотренные", "Recently watched"),
          r("Что досмотреть", "Continue watching"),
        ],
        [0],
      ) +
        group(
          r("Тип", "Type"),
          [
            all,
            r("Фильм", "Film"),
            r("Сериал", "Series"),
            r("Мультфильм", "Cartoon"),
            r("Мультсериал", "Animated series"),
            r("Аниме", "Anime"),
          ],
          [0],
        ) +
        group(
          r("Моя оценка", "My rating"),
          [all, r("Без моей оценки", "Not rated by me")],
          [0],
        ) +
        group(
          r("Кто добавил", "Added by"),
          [all, r("Я", "Me"), "@lena_k", "@dima_s"],
          [0],
        ) +
        group(r("Метки", "Labels"), [
          r("На вечер", "Movie night"),
          r("С семьёй", "Family"),
        ]) +
        group(
          r("Жанры", "Genres"),
          genres,
          active ? [0] : [],
          h("unfold", r("Ещё ", "") + (27 - genres.length) + r("", " more")),
        ) +
        '<div class="cin-apply">' +
        btn(
          r("Показать · ", "Show · ") + (active ? 3 : 7),
          active ? "W2.filtered" : "W2",
        ) +
        btn(r("Сбросить", "Clear"), "W2", "ghost") +
        "</div>",
      bar.words[1],
    );
  }
  // One tap rates a film, then the next one comes. The same sheet opens from Today.
  if (rating) {
    const second = is("ratingNext"),
      next = second ? "W2.rated" : "W2.rating.next";
    over = DS.home(
      "sheet",
      r("Быстрая оценка", "Quick rating") +
        "<small>" +
        (second ? 2 : 1) +
        r(" из 2", " of 2") +
        "</small>",
      (second
        ? DS.home(
            "journey.record",
            r("План 9 из открытого космоса", "Plan 9 from Outer Space"),
            "1957",
            r("Фантастика", "Science fiction"),
          )
        : DS.home(
            "journey.record",
            r("Шарада", "Charade"),
            "1963",
            r("Комедия · Детектив", "Comedy · Mystery"),
          )) +
        (is("ratingChosen")
          ? DS.home("journey.locked", Number(q.get("score")) || 8)
          : is("ratingBack")
            ? DS.home("journey.correct", 8, "W2.rating.chosen")
          : DS.home(
              "journey.scale",
              0,
              second ? "W2.rated" : "W2.rating.chosen",
            )) +
        (is("ratingError")
          ? DS.home(
              "text.error",
              r(
                "Оценка не сохранена. Выберите её ещё раз.",
                "Rating not saved. Choose it again.",
              ),
            )
          : "") +
        '<div class="app-pair">' +
        // The first film has nothing before it.
        btn(bar.words[0], "W2.rating.back", "ghost").replace(
          "<button",
          second ? "<button" : "<button disabled",
        ) +
        btn(is("ratingBack") ? r("Далее", "Next") : r("Пропустить", "Skip"), next, "soft") +
        "</div>",
      bar.words[1],
    );
  }
  if (deleting)
    over = DS.dialog(
      r("Удалить «Шараду»?", "Remove Charade?"),
      r(
        "Заметка и оценки исчезнут у всех участников.",
        "Everyone will lose the note and ratings.",
      ),
      link(DS.home("member.delete.ready", remove), "W2"),
      btn(r("Отмена", "Cancel"), "W3", "ghost"),
    );
  const main = document.querySelector("main");
  main.innerHTML = DS.home(
    "journey.layout",
    content + over,
    DS.home("journey.rail", "watchlist", en),
    DS.bar({ ...bar, offline: bar.offline ?? saved }),
    "watchlist",
    after,
  );
  main.querySelector(".jr-content").classList.add("cin-page");
  const dialog = main.querySelector("dialog");
  if (dialog) {
    dialog.showModal();
    dialog.querySelector("h1").focus();
  }
  main
    .querySelectorAll("[data-ds]")
    .forEach(
      (el, i) => (el.dataset.element = id + "." + el.dataset.ds + "." + i),
    );
  document.body.classList.toggle(
    "one-colour",
    !!main.querySelector(".app-moment"),
  );
  const way = DS.foldBar(main.querySelector(".app-bar"));
  // Everything is drawn after this script, so the static board scrolls once it is ready.
  if (is("scrolled") && way) addEventListener("load", () => scrollTo(0, way));
  if (q.has("pick")) {
    const script = document.createElement("script");
    script.src = "../select.js";
    document.body.append(script);
  } else
    main.addEventListener("click", (event) => {
      const target = event.target.closest("[data-jump]");
      if (!target) return;
      event.preventDefault();
      const state = movieStates.findIndex(
        (item) => item.id === target.dataset.jump,
      );
      if (target.dataset.jump === "W2.rating.chosen") {
        q.set("score", target.textContent);
        q.set("advance", "1");
      }
      if (state < 0) location.href = "../" + destination(target.dataset.jump);
      else {
        q.set("state", state);
        location.search = q.toString();
      }
    });
  if (is("ratingChosen")) {
    document.documentElement.dataset.autoStep = "rating";
    if ((!q.has("pick") && q.has("advance")) || q.has("preview"))
      setTimeout(() => {
        q.delete("advance");
        q.set(
          "state",
          movieStates.findIndex((item) => item.id === "W2.rating.next"),
        );
        location.replace("?" + q);
      }, 500);
  }
})();
