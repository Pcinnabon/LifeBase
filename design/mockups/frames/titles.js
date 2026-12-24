groupOf(17, "TITLE.add", "W2", (p) => {
  // The search is the page: it stands in the bar, the results are rows like in the list.
  const search = (text = "", to = "") => ({
    tools: () =>
      h(
        "bar.search",
        t("Фильм или сериал|Film or series"),
        t(text),
        to,
      ).replace('class="app-search"', 'class="app-search page"'),
  });
  const rows = (caption, ...items) =>
      '<div class="cin-films"><div class="cin-result">' +
      t(caption) +
      "</div>" +
      items.join("") +
      "</div>",
    found = (name, detail, to, known = "") =>
      h("cinema.found", t(name), t(detail), to, t(known)),
    byHand = () =>
      h(
        "cinema.manual",
        t("Ввести вручную|Add manually"),
        t("Если в поиске нет нужного|If the search doesn’t have it"),
      );
  const types =
    "Фильм/Сериал/Мультфильм/Мультсериал/Аниме|Film/Series/Cartoon/Animated series/Anime";
  // One form for both ways to add: filled from TMDB or empty.
  const details = () =>
    heading("Тип|Type") +
    choice(types, 0) +
    heading("Жанры|Genres") +
    choice("Нуар/Детектив/Драма|Film noir/Mystery/Drama", 0, 1) +
    heading("Статус|Status") +
    choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", 0);
  const title = "Добавить|Add a title",
    form = "Новая запись|New entry";
  const manual = "TITLE.add.invalid";
  p(
    "",
    title,
    () =>
      rows(
        "Найдено в TMDB: 3|Found on TMDB: 3",
        found(
          "Призрак оперы|The Phantom of the Opera",
          "Фильм · 1925 · ужасы|Film · 1925 · horror",
          "W3",
          "Уже в списке|Already in the list",
        ),
        found(
          "Леди-призрак|Phantom Lady",
          "Фильм · 1944 · нуар|Film · 1944 · noir",
          "TITLE.add.preview",
        ),
        found(
          "Империя призраков|The Phantom Empire",
          "Сериал · 1935 · фантастика|Series · 1935 · science fiction",
          "TITLE.add.preview",
        ),
        byHand(),
      ),
    "W2",
    search("Призрак|Phantom"),
  );
  p(
    "start",
    title,
    () =>
      rows(
        "Начните вводить название, и здесь появятся фильмы и сериалы из TMDB.|Start typing a title to see films and series from TMDB.",
        byHand(),
      ),
    "W2",
    search("", "TITLE.add"),
  );
  p(
    "preview",
    form,
    () =>
      film("Леди-призрак|Phantom Lady", "1944", "TMDB") +
      details() +
      go("В киносписок|Add to watchlist", "W2.added"),
    "TITLE.add",
  );
  p(
    "invalid",
    form,
    () =>
      field("Название|Title", "", "Введите название|Enter a title") +
      field("Год|Year", "1963") +
      details() +
      go("В киносписок|Add to watchlist", "W2.added"),
    "TITLE.add",
  );
  p(
    "empty",
    title,
    () =>
      summary(
        "Ничего не найдено|No matches",
        "",
        "Проверьте название или введите его вручную.|Check the title or add it manually.",
        "Inbox",
      ) + go("Ввести вручную|Add manually", manual),
    "W2",
    search("Океан|Ocean", "TITLE.add"),
  );
  p(
    "loading",
    title,
    () => h("cinema.loading"),
    "W2",
    search("Призрак|Phantom"),
  );
  p(
    "error",
    title,
    () =>
      retry("Поиск TMDB недоступен.|TMDB search is unavailable.", "TITLE.add") +
      alt("Ввести вручную|Add manually", manual),
    "W2",
    search("Призрак|Phantom"),
  );
});
groupOf(17, "TITLE.edit", "W3", (p) => {
  const labels = () =>
    heading("Метки|Labels") + choice("С семьёй/На вечер|Family/Movie night", 1);
  const status = (n) =>
    heading("Статус|Status") +
    choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", n);
  // The year of a film found on TMDB comes from there. Only a manual entry can change it.
  const about = (type, year) =>
    heading("Тип|Type") +
    choice(
      "Фильм/Сериал/Мультфильм/Мультсериал/Аниме|Film/Series/Cartoon/Animated series/Anime",
      type,
    ) +
    (year ? field("Год|Year", year) : "") +
    heading("Жанры|Genres") +
    choice("Детектив/Комедия/Драма|Mystery/Comedy/Drama", 0, 1);
  const form = () =>
    [
      field("Название|Title", "Шарада|Charade"),
      status(3),
      field("Дата просмотра|Watched on", "14.06.2027|06/14/2027"),
      labels(),
      field(
        "Заметка|Note",
        "Саундтрек отдельный восторг|The soundtrack is a treat",
      ),
      about(0, "1963"),
    ].join("");
  const series = () =>
    field("Название|Title", "Северный экспресс|Northern Express") +
    status(1) +
    field("Сезон|Season", "2") +
    field("Серия|Episode", "4") +
    labels() +
    field("Заметка|Note", "На выходные|For the weekend") +
    about(1);
  const save = { save: "TITLE.edit.saving", leave: "TITLE.edit.leave" };
  p("", "Изменить|Edit", form, "W3", save);
  p("saving", "Изменить|Edit", form, "TITLE.edit", { saved: "W3" });
  p("leave", "Изменить|Edit", () =>
    leaving(
      "TITLE.edit",
      "Изменения в «Шараде» ещё не сохранены.|Your changes to Charade aren’t saved yet.",
      "TITLE.edit.saving",
      "W3",
    ),
  );
  p(
    "error",
    "Изменить|Edit",
    () =>
      h(
        "text.error",
        t(
          "Не сохранено. Проверьте подключение.|Not saved. Check your connection.",
        ),
      ) + series(),
    "W3.series",
    { ...save, failed: true },
  );
  p("series", "Изменить|Edit", series, "W3.series", save);
});
