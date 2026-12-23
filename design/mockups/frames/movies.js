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
    ? DS.notice(
        r(
          "Нет сети. Это сохранённая копия, изменить её можно после подключения.",
          "Offline. This is a saved copy. Reconnect to make changes.",
        ),
      )
    : "";
  const personal = is("personal"),
    detail = base === "W3",
    lists = base === "W1",
    filters = base === "WL.filters",
    empty = is("empty") && base === "W2",
    browsing = !lists && !empty && !is("loading", "error");
  const statuses = DS.watchStatuses(en, personal);
  // Title, year and genre, status, average, colour of the stripe
  const film = (ru, eng, about, aboutEn, status, average = 0) => ({
    name: r(ru, eng),
    about: r("Фильм · ", "Film · ") + r(about, aboutEn),
    comedy: aboutEn.includes("comedy"),
    status,
    average,
  });
  const films = [
    film("Шарада", "Charade", "1963 · детектив", "1963 · mystery", 3, 8),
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
    ),
  ];
  if (is("added"))
    films.unshift(
      film("Дальний берег", "Distant Shore", "2025 · драма", "2025 · drama", 0),
    );
  if (is("long"))
    films[0].name = r(
      "Невероятные приключения путешественников на краю Вселенной",
      "The Extraordinary Adventures of Travellers at the Edge of the Universe",
    );
  if (personal) films[0].average = 9;
  if (is("series"))
    Object.assign(films[0], {
      name: r("Северный экспресс", "Northern Express"),
      about: r("Сериал · 2024 · Сезон 2, серия 4", "Series · 2024 · S2 E4"),
      status: 1,
    });
  const row = (f, open = false) =>
    h(
      open ? "filmOpen" : "film",
      f.name,
      f.about,
      statuses[f.status],
      f.average ? f.average.toFixed(1).replace(".", en ? "." : ",") : "—",
      Math.round(f.average),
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
    // On a phone the order of the list opens the filters, the bar keeps its room for the name.
    const order = phone
      ? btn(
          art.Filters + r("Сначала новые", "Newest first"),
          "WL.filters",
          "soft",
        )
      : r("Сначала новые", "Newest first");
    const line = is("filtered")
      ? result(found, link(DS.chip(r("Комедия ×", "Comedy ×"), true), "W2"))
      : is("search", "none")
        ? result(found)
        : is("main", "multiple", "personal") && base === "W2"
          ? result(order, h("quick", r("Оценить · 2", "Rate · 2")))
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
      saved + line + shown.map((f, i) => row(f, panel && !i)).join("");
    return panel
      ? '<div class="cin-split"><div class="cin-films">' +
          rows +
          "</div>" +
          DS.film(en, s, is("offline")) +
          "</div>"
      : '<div class="cin-films">' + rows + "</div>";
  };
  let content = "",
    over = "",
    after = "";
  if (lists) {
    bar.title = r("Киносписки", "Watchlists");
    const create = r("Создать список", "Create watchlist");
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
          : saved +
            (is("lost")
              ? DS.notice(
                  r(
                    "Список «Вечер кино» больше недоступен: его удалили или закрыли вам доступ.",
                    "Movie night is no longer available: it was deleted or your access ended.",
                  ),
                )
              : "") +
            DS.watchlists(en) +
            (saved ? "" : btn(create, "SHARE.list.new"));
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
    if (is("multiple")) bar.back = "W1";
    const icon = (key, glyph, label, to, cls = "") =>
      DS.barIcon(key, glyph, label, to).replace(
        'class="icon"',
        'class="icon ' + cls + '"',
      );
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
      ? h("loading")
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
              "TITLE.add",
              "Tickets",
            )
          : watchlist();
    if (browsing) {
      const count = (i) => films.filter((f) => f.status === i).length;
      bar.tabs = [
        [all, "W2", films.length],
        ...statuses.map((label, i) => [label, "W2", count(i)]),
      ];
      bar.tools =
        icon("search", "Search", find, "W2.search", "phone") +
        search("desk") +
        DS.home("bar.action", "Filters", filterName, "WL.filters", false) +
        (saved ? "" : DS.home("bar.action", "Plus", add, "TITLE.add")) +
        settings;
      if (phone && query)
        Object.assign(bar, { back: "W2", tools: search("phone") });
      if (!saved && !query && !detail) after = DS.home("fab", add, "TITLE.add");
    }
    const more =
      detail && browsing && !saved
        ? icon("more", "Ellipsis", remove, "TITLE.delete")
        : "";
    const kind = is("series") ? r("Сериал", "Series") : r("Фильм", "Movie");
    if (detail && phone) {
      Object.assign(bar, { title: kind, sub: "", back: "W2", tools: more });
      delete bar.tabs;
      if (browsing) content = saved + DS.film(en, s, !!saved);
    } else if (more)
      content = content.replace(
        '<div class="cin-panel">',
        '<div class="cin-panel"><div class="cin-result"><b>' +
          kind +
          "</b>" +
          more +
          "</div>",
      );
  }
  if (is("added"))
    over = DS.toast(
      r("«Дальний берег» добавлен в список", "Distant Shore added to the list"),
    );
  if (is("rated"))
    over = DS.toast(
      r("Все просмотренные фильмы оценены", "Every watched title is rated"),
    );
  if (filters) {
    const active = is("selected");
    const group = (title, labels, on = []) =>
      h(
        "block",
        title,
        labels
          .map((label, i) =>
            link(DS.chip(label, on.includes(i)), "WL.filters.selected"),
          )
          .join(""),
      );
    over = DS.home(
      "sheet",
      r("Фильтры и сортировка", "Filters and sorting"),
      group(
        r("Порядок", "Sort by"),
        [
          r("Сначала новые", "Newest first"),
          r("Сначала старые", "Oldest first"),
          r("По названию", "Title"),
          r("По оценке", "Rating"),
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
          r("Жанры", "Genres"),
          [
            r("Детектив", "Mystery"),
            r("Комедия", "Comedy"),
            r("Ужасы", "Horror"),
            r("Фантастика", "Science fiction"),
          ],
          active ? [1] : [],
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
        '<div class="cin-apply">' +
        btn(
          r("Показать · ", "Show · ") + (active ? 3 : 7),
          active ? "W2.filtered" : "W2",
        ) +
        btn(r("Сбросить", "Clear"), "W2", "soft") +
        "</div>",
    );
  }
  const main = document.querySelector("main");
  main.innerHTML = DS.home(
    "journey.layout",
    content + over,
    DS.home("journey.rail", "watchlist", en),
    DS.bar(bar),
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
    id !== "W2.none" && !!main.querySelector(".app-moment"),
  );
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
      if (state < 0) location.href = "../" + destination(target.dataset.jump);
      else {
        q.set("state", state);
        location.search = q.toString();
      }
    });
})();
