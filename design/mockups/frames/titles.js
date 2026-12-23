groupOf(17, "TITLE.add", "W2", (p) => {
  const search = (text = "Шарада|Charade") =>
    field("Поиск в TMDB|Search TMDB", text);
  const found = (name, detail, to) => task(name, detail, to, "Film");
  const types =
    "Фильм/Сериал/Мультфильм/Мультсериал/Аниме|Film/Series/Cartoon/Animated series/Anime";
  // One form for both ways to add: filled from TMDB or empty.
  const details = () =>
    heading("Тип|Type") +
    choice(types, 0) +
    heading("Жанры|Genres") +
    choice("Комедия/Детектив/Драма|Comedy/Mystery/Drama", 0, 1) +
    heading("Статус|Status") +
    choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", 0);
  const title = "Добавить|Add a title",
    form = "Новый фильм|New title";
  const manual = "TITLE.add.invalid";
  p(
    "",
    title,
    () =>
      search() +
      found("Шарада|Charade", "Фильм · 1963|Film · 1963", "TITLE.add.preview") +
      found(
        "Шарада 2|Charade 2",
        "Фильм · 1965 · Уже в списке|Film · 1965 · Already in the list",
        "W3",
      ) +
      alt("Ввести вручную|Add manually", manual),
  );
  p(
    "preview",
    form,
    () =>
      film(undefined, "1963", "TMDB") +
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
      search("Океан|Ocean") +
      summary(
        "Ничего не нашли|No results",
        "",
        "Уточните год или введите название вручную.|Try adding a year or enter the title manually.",
        "Inbox",
      ) +
      go("Ввести вручную|Add manually", manual),
  );
  p("loading", title, () => search() + h("cinema.loading"));
  p(
    "error",
    title,
    () =>
      search() +
      retry("Поиск TMDB недоступен.|TMDB search is unavailable.", "TITLE.add") +
      alt("Ввести вручную|Add manually", manual),
  );
});
groupOf(17, "TITLE.edit", "W3", (p) => {
  const labels = () =>
    heading("Метки|Labels") + choice("С семьёй/На вечер|Family/Movie night", 1);
  const status = (n) =>
    heading("Статус|Status") +
    choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", n);
  const form = () =>
    [
      field("Название|Title", "Шарада|Charade"),
      status(3),
      field("Дата просмотра|Watched on", "14.06.2027|06/14/2027"),
      labels(),
      field(
        "Общая заметка|Shared note",
        "Саундтрек отдельный восторг|The soundtrack is a treat",
      ),
    ].join("");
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
      field("Название|Title", "Северный экспресс|Northern Express") +
      status(1) +
      field("Сезон|Season", "2") +
      field("Серия|Episode", "4") +
      labels() +
      field("Общая заметка|Shared note", "На выходные|For the weekend") +
      h(
        "text.error",
        t(
          "Не сохранено. Проверьте подключение.|Not saved. Check your connection.",
        ),
      ),
    "W3.series",
    { ...save, failed: true },
  );
});
groupOf(17, "TITLE.rate", "W2", (p) => {
  const scale = (next, mode = "scale", rating = 0) =>
    panel(
      heading("Ваша оценка|Your rating"),
      j(mode, pickedRating ?? rating, next),
    );
  const title = "Быстрая оценка|Quick rating";
  const count = (n) => ({ sub: n + " из 2|" + n + " of 2" });
  const later = (next) =>
    actions(alt("Пропустить|Skip", next), ghost("Закончить|Finish", "W2"));
  p(
    "",
    title,
    () =>
      film(undefined, "1963") +
      scale("TITLE.rate.chosen") +
      later("TITLE.rate.next"),
    "W2",
    count(1),
  );
  p(
    "chosen",
    title,
    () => film(undefined, "1963") + scale("", "locked", 8),
    "W2",
    count(1),
  );
  p(
    "next",
    title,
    () =>
      film("Объезд|Detour", "1945", "Нуар|Film noir") +
      scale("W2.rated") +
      later("W2"),
    "TITLE.rate",
    count(2),
  );
  p(
    "error",
    title,
    () =>
      film(undefined, "1963") +
      scale("TITLE.rate.chosen") +
      h(
        "text.error",
        t(
          "Оценка не сохранена. Выберите её ещё раз.|Rating not saved. Choose it again.",
        ),
      ) +
      later("TITLE.rate.next"),
    "W2",
    count(1),
  );
});
groupOf(17, "TITLE.delete", "W3", (p) =>
  p("", "Удаление|Remove title", () =>
    confirmAction(
      "Удалить «Шараду»?|Remove Charade?",
      "Заметка и оценки исчезнут у всех участников.|Everyone will lose the note and ratings.",
      "Удалить|Remove",
      "W2",
      "W3",
      "danger",
      {
        base: "W3",
        title: "Фильм|Movie",
        previous: "W2",
        render: () => DS.film(en),
      },
    ),
  ),
);
