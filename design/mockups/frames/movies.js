window.moviesReady = (async () => {
  const q = new URLSearchParams(location.search),
    en = q.get("lang") === "en",
    r = (a, b) => (en ? b : a);
  document.documentElement.lang = en ? "en" : "ru";
  document.documentElement.className =
    q.get("theme") === "dark" ? "dark" : "light";
  const { base, state: s, id } = movieStates[Number(q.get("state")) || 0],
    lists = base === "W1",
    filters = base === "WL.filters",
    personal = s === "personal";
  const main = document.querySelector("main"),
    h = (key, ...args) => DS.home("cinema." + key, ...args);
  let n = 0;
  const btn = (text, v = "primary") => DS.button("movie" + n++, text, v),
    icon = (k, t) => DS.button("movie" + n++, art[k], "icon", t),
    close = () => icon("X", r("Закрыть", "Close")),
    back = () => icon("ArrowLeft", r("Назад", "Back")),
    block = (t, c) => h("block", t, c),
    chips = (labels, selected = []) =>
      labels.map((t, i) => DS.chip(t, selected.includes(i))).join("");
  const add = r("Добавить фильм", "Add a title"),
    create = r("Создать список", "Create watchlist"),
    all = r("Все", "All"),
    reset = r("Сбросить фильтры", "Clear filters"),
    retry = r("Повторить", "Try again"),
    name = r("Кино по пятницам", "Friday movie night"),
    mine = r("Только я", "Only me"),
    group = r("3 участника", "3 members"),
    sort = r("Сначала новые", "Newest first"),
    genre = r("Жанры", "Genres"),
    filterTitle = r("Фильтры и сортировка", "Filters and sorting");
  const statuses = personal
    ? r(
        ["Хочу", "Смотрю", "Пауза", "Посмотрел"],
        ["Want", "Watching", "Paused", "Watched"],
      )
    : r(
        ["Хотим", "Смотрим", "Пауза", "Посмотрели"],
        ["Want", "Watching", "Paused", "Watched"],
      );
  const message = (t, d, a, img) =>
      DS.home("summary." + (img || "MovieNight"), t, d, btn(a)),
    error = message(
      r("Не удалось загрузить", "Couldn’t load"),
      r("Попробуйте ещё раз.", "Try again in a moment."),
      retry,
      "CircleAlert",
    ),
    offline = message(
      r("Нет сети", "You’re offline"),
      r(
        "Проверьте подключение и обновите страницу.",
        "Check your connection and refresh.",
      ),
      r("Обновить", "Refresh"),
      "WifiOff",
    ),
    empty = message(
      r("Здесь пока нет фильмов", "No titles yet"),
      r(
        "Начните с фильма или сериала, который хочется посмотреть.",
        "Start with a film or series you want to watch.",
      ),
      add,
      "Tickets",
    );
  const fallback =
    s === "loading"
      ? h(lists ? "loadingLists" : "loading")
      : s === "error"
        ? error
        : s === "offline"
          ? offline
          : s === "gone"
            ? message(
                r("Записи больше нет", "Title removed"),
                r(
                  "Её удалил другой участник списка.",
                  "Another member removed it from the watchlist.",
                ),
                r("К списку", "Back to watchlist"),
                "CircleAlert",
              )
            : "";
  const genres = r(
    ["Детектив", "Ужасы", "Нуар", "Комедия", "", "", "Фантастика"],
    ["Mystery", "Horror", "Noir", "Comedy", "", "", "Science fiction"],
  );
  const title = personal
    ? r("Мои фильмы", "My movies")
    : s === "long"
      ? r(
          "Вечера классического кино для всей нашей большой компании",
          "Classic movie nights with the whole neighbourhood",
        )
      : name;
  const header = (t, sub, prev = false) =>
    '<div class="movie-tools">' +
    (prev ? back() : "") +
    h("heading", t, sub, close()) +
    "</div>";
  let content = "",
    filterPanel = "";
  if (lists) {
    const cards =
      '<div class="movie-cards">' +
      h("list", name, group, statuses) +
      h(
        "list",
        r("Семейные выходные", "Family weekends"),
        r("2 участника", "2 members"),
        statuses,
        [8, 2, 0, 12],
        2,
      ) +
      h(
        "list",
        r("Мои фильмы", "My movies"),
        mine,
        r(["Хочу", "Смотрю", "Пауза", "Посмотрел"], statuses),
        [5, 1, 0, 6],
        1,
      ) +
      "</div>";
    content =
      fallback ||
      (s === "empty"
        ? message(
            r("Создайте первый список", "Create your first watchlist"),
            r(
              "Или откройте ссылку-приглашение от друга.",
              "Or open an invitation link from a friend.",
            ),
            create,
          )
        : s === "lost"
          ? message(
              r("Список недоступен", "Watchlist unavailable"),
              r(
                "Возможно, список удалён или у вас больше нет доступа.",
                "The list may have been deleted or your access changed.",
              ),
              r("К моим спискам", "My watchlists"),
              "CircleAlert",
            )
          : cards + btn(create));
  }
  const noMatches = message(
    r("Ничего не найдено", "No matches"),
    r(
      "Измените запрос или сбросьте фильтры.",
      "Change your search or clear filters.",
    ),
    reset,
    "Inbox",
  );
  const placeholder = message(
    r("Что посмотрим?", "What shall we watch?"),
    r(
      "Выберите фильм слева или добавьте новый в список.",
      "Select a title on the left or add a new one.",
    ),
    add,
  );
  if (filters) {
    const active = s === "selected" || s === "empty",
      zero = s === "empty";
    filterPanel =
      header(filterTitle, title, false) +
      block(
        r("Порядок", "Sort by"),
        chips(
          [
            sort,
            r("Сначала старые", "Oldest first"),
            r("По названию", "Title"),
            r("По оценке", "Rating"),
          ],
          [s === "sort" ? 3 : 0],
        ),
      ) +
      block(
        r("Тип", "Type"),
        chips(
          [
            all,
            r("Фильм", "Film"),
            r("Сериал", "Series"),
            r("Мультфильм", "Cartoon"),
            r("Мультсериал", "Animated series"),
            r("Аниме", "Anime"),
          ],
          [zero ? 1 : 0],
        ),
      ) +
      block(
        genre + r(" · все выбранные", " · match all"),
        chips([genres[0], genres[3], genres[1], genres[6]], zero ? [0, 2] : []),
      ) +
      block(
        r("Кто добавил", "Added by"),
        chips([all, r("Я", "Me"), "@lena_k", "@dima_s"], [active ? 2 : 0]),
      ) +
      block(
        r("Метки", "Labels"),
        chips([r("На вечер", "Movie night"), r("С семьёй", "Family")]),
      ) +
      (zero
        ? block(
            r("Нет совпадений", "No matches"),
            r("Уберите один из жанров.", "Remove a genre."),
          )
        : btn(
            r("Показать", "Show results") +
              " · " +
              (active ? 1 : matchMedia("(max-width: 959px)").matches ? 7 : 42),
          )) +
      btn(reset, "soft");
  }
  main.replaceChildren(
    await renderCinema({
      base,
      state: s,
      personal,
      title,
      content,
      placeholder,
      fallback,
      emptyMessage: empty,
      noMatches,
      filterPanel,
      en,
      r,
      back: back(),
    }),
  );
  for (const el of main.querySelectorAll("[data-ds]")) {
    const key = el.dataset.ds;
    if (/^cinema.(phoneRow|desktopRow)/.test(key)) el.dataset.jump = "W3";
    if (key === "cinema.add") el.dataset.jump = "TITLE.add";
    if (key === "cinema.ratings") el.dataset.jump = "TITLE.rate.single";
    if (["cinema.status", "cinema.note", "cinema.description"].includes(key))
      el.dataset.jump = "TITLE.edit";
    if (key === "cinema.list") el.dataset.jump = "W2.multiple";
    if (el.matches("button") && el.textContent.includes(create))
      el.dataset.jump = "SHARE.list.new";
    if (s === "gone" && el.matches(".primary")) el.dataset.jump = "W2";
    if (el.matches("button") && el.textContent.includes(add))
      el.dataset.jump = "TITLE.add";
  }
  main
    .querySelector('[data-ds="cinema.desktopTabs"]')
    ?.lastElementChild.setAttribute("data-jump", "TITLE.add");
  main
    .querySelector(
      '[data-ds="cinema.desktopHeader"] > div:first-of-type, [data-ds="cinema.phoneHeader"] > div',
    )
    ?.setAttribute("data-jump", "SHARE.list");
  main
    .querySelectorAll("[data-ds]")
    .forEach(
      (el, i) => (el.dataset.element = id + "." + el.dataset.ds + "." + i),
    );
  if (!q.has("pick"))
    main.addEventListener("click", (event) => {
      const link = event.target.closest("[data-jump]");
      if (!link) return;
      event.preventDefault();
      const state = movieStates.findIndex(
        (item) => item.id === link.dataset.jump,
      );
      if (state < 0) {
        location.href = "../" + destination(link.dataset.jump);
        return;
      }
      q.set("state", state);
      location.search = q.toString();
    });
  if (q.has("pick")) {
    const script = document.createElement("script");
    script.src = "../select.js";
    document.body.append(script);
  }
})();
