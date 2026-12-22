groupOf(17, "TITLE.add", "W2", (p) => {
  const search = (text = "Шарада|Charade") =>
    field("Поиск в TMDB|Search TMDB", text);
  p(
    "",
    "Добавить фильм|Add a title",
    () =>
      search() +
      jump(film(undefined, "1963 · TMDB"), "TITLE.add.preview") +
      jump(
        film(
          "Шарада 2|Charade 2",
          "1965 · Уже есть в списке|1965 · Already in watchlist",
          "Комедия|Comedy",
        ),
        "TITLE.add.duplicate",
      ) +
      alt("Ввести вручную|Add manually", "TITLE.add.manual"),
  );
  p(
    "preview",
    "Карточка TMDB|TMDB preview",
    () =>
      film(undefined, "1963 · TMDB") +
      choice(
        "Фильм/Сериал/Мультфильм/Мультсериал/Аниме|Film/Series/Cartoon/Animated series/Anime",
        0,
      ) +
      choice("Комедия/Детектив/Драма|Comedy/Mystery/Drama", 0, 1) +
      choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", 0) +
      go("В киносписок|Add to watchlist", "TITLE.add.saved"),
    "TITLE.add",
  );
  p(
    "manual",
    "Вручную|Manual entry",
    () =>
      field("Название|Title", "Шарада|Charade") +
      field("Год|Year", "1963") +
      choice(
        "Фильм/Сериал/Мультфильм/Мультсериал/Аниме|Film/Series/Cartoon/Animated series/Anime",
        0,
      ) +
      choice("Комедия/Драма/Детектив|Comedy/Drama/Mystery", 0, 2) +
      go("Добавить|Add", "TITLE.add.saved"),
    "TITLE.add",
  );
  p(
    "invalid",
    "Вручную|Manual entry",
    () =>
      field("Название|Title", "", "Введите название|Enter a title") +
      field("Год|Year", "1963") +
      actions(
        go("Добавить|Add", "TITLE.add.invalid"),
        alt("Отмена|Cancel", "TITLE.add"),
      ),
  );
  p(
    "duplicate",
    "Уже в списке|Already added",
    () =>
      film("Шарада 2|Charade 2", "1965", "Комедия|Comedy") +
      go("Открыть запись|Open entry", "W3"),
  );
  p(
    "empty",
    "Добавить фильм|Add a title",
    () =>
      search("Океан|Ocean") +
      summary(
        "Ничего не нашли|No results",
        "TMDB",
        "Уточните год или введите название вручную.|Try adding a year or enter the title manually.",
      ) +
      go("Ввести вручную|Add manually", "TITLE.add.manual"),
  );
  p(
    "loading",
    "Добавить фильм|Add a title",
    () => search() + h("cinema.loading"),
  );
  p(
    "error",
    "Добавить фильм|Add a title",
    () =>
      search() +
      retry("Поиск TMDB недоступен.|TMDB search is unavailable.", "TITLE.add") +
      alt("Ввести вручную|Add manually", "TITLE.add.manual"),
  );
  p(
    "saved",
    "Фильм добавлен|Title added",
    () =>
      toast("Добавлено в киносписок|Added to watchlist") +
      film(undefined, "1963") +
      actions(go("Открыть|Open", "W3"), alt("К списку|Watchlist", "W2")),
  );
});
groupOf(17, "TITLE.edit", "W3", (p) => {
  const editor = () =>
    field("Название|Title", "Северный экспресс|Northern Express") +
    choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", 1) +
    field("Сезон|Season", "2") +
    field("Серия|Episode", "4") +
    field("Общая заметка|Shared note", "На выходные|For the weekend") +
    choice("С семьёй/На вечер|Family/Movie night", 1);
  p(
    "",
    "Изменить запись|Edit entry",
    () =>
      editor() +
      actions(
        go("Сохранить|Save", "W3.series"),
        alt("Отмена|Cancel", "W3.series"),
      ),
  );
  p(
    "done",
    "Дата просмотра|Watch date",
    () =>
      film(undefined, "1963") +
      choice("Хотим/Смотрим/Пауза/Посмотрели|Want/Watching/Paused/Watched", 3) +
      field("Посмотрели|Watched on", "14.06.2027|06/14/2027") +
      go("Сохранить|Save", "TITLE.rate.single"),
  );
  p(
    "error",
    "Изменить запись|Edit entry",
    () =>
      editor() +
      h(
        "text.error",
        t(
          "Не сохранено. Проверьте подключение.|Not saved. Check your connection.",
        ),
      ) +
      go("Повторить|Retry", "W3.series"),
  );
});
groupOf(17, "TITLE.rate", "W2", (p) => {
  const second = () => film("Объезд|Detour", "1945 · 2 / 2", "Нуар|Film noir");
  const scale = (next, mode = "scale", rating = 0) =>
    panel(
      note("Ваша оценка|Your rating"),
      j(mode, pickedRating ?? rating, next),
    );
  const title = "Быстрая оценка|Quick rating";
  p(
    "",
    title,
    () =>
      film() +
      scale("TITLE.rate.chosen") +
      actions(
        alt("Пропустить|Skip", "TITLE.rate.next"),
        alt("Закончить|Finish", "W2"),
      ),
  );
  p(
    "chosen",
    title,
    () =>
      film() +
      scale("", "locked", 8) +
      note(
        t("Ваша оценка|Your rating") + " · " + (pickedRating ?? 8) + " / 10",
      ),
  );
  p(
    "next",
    title,
    () =>
      second() +
      scale("TITLE.rate.last") +
      actions(
        alt("Пропустить|Skip", "TITLE.rate.skipped"),
        alt("К предыдущему|Previous title", "TITLE.rate.correct"),
        alt("Закончить|Finish", "W2"),
      ),
  );
  p(
    "correct",
    "Изменить оценку|Change rating",
    () =>
      film() +
      scale("TITLE.rate.next", "correct", 8) +
      alt("Отмена|Cancel", "TITLE.rate.next"),
  );
  p(
    "last",
    title,
    () =>
      second() +
      scale("", "locked", 9) +
      note(
        t("Ваша оценка|Your rating") + " · " + (pickedRating ?? 9) + " / 10",
      ),
  );
  p(
    "done",
    "Готово|Done",
    () =>
      summary(
        "2 из 2|2 of 2",
        title,
        "Все просмотренные фильмы оценены.|All watched titles rated.",
        "CircleCheck",
      ) + go("К списку|Watchlist", "W2"),
  );
  p(
    "skipped",
    title,
    () =>
      summary(
        "Остался 1 фильм|One title left",
        title,
        "Можно продолжить позже.|Resume whenever you like.",
      ) +
      actions(
        go("Продолжить|Resume", "TITLE.rate.next"),
        alt("Закончить|Finish", "W2"),
      ),
  );
  p(
    "empty",
    title,
    () =>
      summary(
        "Оценки на месте|All caught up",
        title,
        "Нет просмотренных фильмов без оценки.|No unrated watched titles.",
      ) + go("К списку|Watchlist", "W2"),
  );
  p(
    "error",
    title,
    () =>
      film() +
      retry(
        "Оценка не сохранена. Карточка осталась на месте.|Rating not saved. Your card is still here.",
        "TITLE.rate.chosen",
      ),
  );
  p(
    "group",
    "Оценки|Ratings",
    () =>
      film(undefined, "1963") +
      panel(
        row("Моя оценка|My rating", "8"),
        row("Средняя|Average", "8,2|8.2"),
        row("@lena_k", "9"),
        row("@dima_s", "7"),
        row("@alex", "8"),
        row("@mira", "9"),
      ),
    "W3",
  );
  p(
    "single",
    "Оценки|Ratings",
    () =>
      film(undefined, "1963") +
      scale("W3", "correct", 8) +
      panel(
        row("@lena_k", "9"),
        row("@dima_s", "7"),
        row("Средняя|Average", "8"),
      ) +
      alt("Убрать мою оценку|Remove my rating", "W3"),
    "W3",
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
        title: "Фильм|Movie",
        previous: "W2",
        render: () =>
          film(undefined, "1963") +
          panel(
            row("Моя оценка|My rating", "8"),
            row("Средняя|Average", "8,2|8.2"),
          ),
      },
    ),
  ),
);
