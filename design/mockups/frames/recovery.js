// Everything else about the connection and updates is a line on the screen where it happens.
groupOf(23, "PWA.lost", "", (p) =>
  p(
    "unknown",
    "Страница не найдена|Page not found",
    () =>
      summary(
        "Такой страницы нет|No such page",
        "",
        "Проверьте адрес или вернитесь на главную.|Check the address or go back to Today.",
        "CircleAlert",
      ) + go("На главную|Go to Today", "H1"),
  ),
);
