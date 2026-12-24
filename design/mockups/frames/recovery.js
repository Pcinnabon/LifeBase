// Everything else about the connection and updates is a line on the screen where it happens.
groupOf(23, "PWA.lost", "", (p) =>
  p(
    "unknown",
    "LifeBase",
    () =>
      summary(
        "Страница не найдена|Page not found",
        "",
        "Возможно, адрес набран с ошибкой или страницу удалили.|The address may have a typo, or the page was deleted.",
        "CircleAlert",
      ) + go("На «Сегодня»|Go to Today", "H1"),
  ),
);
// A page that threw while it was drawn. The bar and the menu stay, so there is always a way on.
// The button loads the page again without the server data saved on the device: that data may be
// the cause. Unsent marks of a workout are never touched. Offline the saved data stays too.
const broken = (detail) =>
  summary("Страница сломалась|This page broke", "", detail, "CircleAlert") +
  go("Обновить страницу|Reload the page", "TRAIN.today");
groupOf(23, "PWA.crash", "", (p) => {
  p(
    "section",
    "Тренировки|Workouts",
    () =>
      broken(
        "Обычно помогает обновление. Ваши записи на месте, неотправленные отметки тоже.|Reloading usually helps. Your records are safe, and so are the marks not sent yet.",
      ),
    "",
    { tone: "workouts" },
  );
  p(
    "offline",
    "Тренировки|Workouts",
    () =>
      offline("", "") +
      broken(
        "Попробуйте обновить её. Если не поможет, повторите, когда появится сеть.|Try reloading it. If that doesn’t help, try again once you’re back online.",
      ),
    "",
    { tone: "workouts" },
  );
});
