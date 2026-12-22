groupOf(23, "PWA.install", "H1", (p) => {
  p(
    "",
    "Установка|Install",
    () =>
      summary(
        "LifeBase",
        "На главный экран|Home screen",
        "Открывайте сайт как приложение.|Launch the site like an app.",
      ) +
      actions(
        go("Установить|Install", "PWA.install.ready"),
        alt("Инструкция для iPhone|iPhone instructions", "PWA.install.ios"),
        alt("Позже|Later", "H1"),
      ),
  );
  p(
    "ios",
    "На экран «Домой»|Add to Home Screen",
    () =>
      summary(
        "Safari",
        "LifeBase",
        "В меню «Поделиться» выберите «На экран Домой», затем «Добавить».|Open Share, choose Add to Home Screen, then Add.",
      ) + go("Готово|Done", "H1"),
  );
  p(
    "ready",
    "Приложение установлено|Installed",
    () =>
      summary(
        "LifeBase",
        "Готово|Ready",
        "Теперь доступно с главного экрана.|Now on your home screen.",
        "CircleCheck",
      ) + go("Открыть|Open", "H1"),
  );
  p(
    "permission",
    "Разрешение|Permission",
    () =>
      summary(
        "Сигнал таймера|Timer alert",
        "",
        "Разрешить уведомления, когда окно свёрнуто?|Allow notifications while minimized?",
      ) +
      actions(
        go("Продолжить|Continue", "TRAIN.timer"),
        alt("Не сейчас|Not now", "PWA.install.denied"),
      ),
    "TRAIN.timer",
  );
  p(
    "denied",
    "Уведомления|Notifications",
    () =>
      summary(
        "Нет разрешения|Permission denied",
        "",
        "Включите уведомления в настройках сайта или оставьте таймер открытым.|Enable site notifications or keep the timer open.",
        "CircleAlert",
      ) + go("К таймеру|Timer", "TRAIN.timer"),
    "TRAIN.timer",
  );
});
groupOf(23, "PWA.update", "H1", (p) => {
  p(
    "",
    "Обновление|Update",
    () =>
      summary(
        "Новая версия|Update available",
        "",
        "Перезагрузите приложение, когда будете готовы.|Reload when ready.",
      ) + actions(go("Обновить|Reload", "H1"), alt("Позже|Later", "H1")),
  );
  p("wait", "Синхронизация|Sync", () =>
    task(
      "2 изменения|2 changes",
      "Отправить записи с устройства|Sync device changes",
      "PWA.sync",
      "Smartphone",
    ),
  );
});
groupOf(23, "PWA.sync", "H1", (p) => {
  p(
    "",
    "Синхронизация|Sync",
    () =>
      summary(
        "Без сети|Offline",
        "",
        "Изменения отправятся после подключения.|Changes sync when online.",
        "WifiOff",
      ) +
      panel(row("Подходы|Sets", "2"), row("Зарядка|Routine", "1")) +
      actions(
        go("Повторить|Retry", "PWA.sync.busy"),
        alt("К занятию|Session", "T5.offline"),
      ),
  );
  p(
    "logout",
    "Выход|Sign out",
    () =>
      ask(
        "PWA.sync",
        "Выйти из LifeBase?|Sign out of LifeBase?",
        "3 отметки ещё не отправлены. При выходе они будут потеряны. Чтобы сохранить их, останьтесь и дождитесь синхронизации.|3 unsynced changes will be lost. Stay signed in until sync finishes to keep them.",
        del("Выйти|Sign out", "A1"),
        alt("Остаться|Stay signed in", "PWA.sync"),
      ),
    "PWA.sync",
  );
  p(
    "read",
    "Без сети|Offline",
    () =>
      DS.notice(
        t(
          "Нет сети · Показаны последние данные. Изменения доступны только в занятиях.|Offline · Last saved data. Only workouts can be changed.",
        ),
      ) +
      task(
        "Кино по пятницам|Friday movie night",
        "Только чтение|Read only",
        "W2.offline",
        "Clapperboard",
      ) +
      task(
        "Силовая|Strength",
        "Можно отмечать подходы|Log sets offline",
        "T5.offline",
        "Dumbbell",
      ),
  );
  p(
    "busy",
    "Синхронизация|Sync",
    () =>
      panel(row("Отправляем|Sending", "1 / 3"), DS.progress(0, 3)) +
      note("Можно продолжать занятие.|You can keep training meanwhile."),
  );
  p("error", "Синхронизация|Sync", () =>
    retry(
      "Изменения сохранены на устройстве.|Changes remain on this device.",
      "PWA.sync.busy",
    ),
  );
  p(
    "expired",
    "Синхронизация|Sync",
    () =>
      summary(
        "Запись старше 48 ч|Record older than 48 h",
        "",
        "Проверьте день в календаре.|Review the day in the calendar.",
        "CircleAlert",
      ) + go("Календарь|Calendar", "CAL.day"),
  );
  p(
    "done",
    "Синхронизация|Sync",
    () =>
      summary(
        "Готово|Up to date",
        "",
        "Отправлены все 3 изменения.|All 3 changes synced.",
        "CircleCheck",
      ) + go("Продолжить|Continue", "T5"),
  );
});
groupOf(23, "PWA.lost", "H1", (p) => {
  for (const [key, title, detail, to] of [
    [
      "",
      "Доступ закрыт|Access lost",
      "Список больше недоступен.|This watchlist is no longer available.",
      "W1",
    ],
    [
      "unknown",
      "Страница не найдена|Page not found",
      "Проверьте адрес.|Check the address.",
      "H1",
    ],
    [
      "auth",
      "Сессия истекла|Session expired",
      "Войдите снова для синхронизации.|Sign in again to sync.",
      "A1",
    ],
    [
      "offline",
      "Нет сохранённой копии|No saved copy",
      "Подключитесь к сети для первого входа.|Connect for first sign-in.",
      "A1",
    ],
  ])
    p(
      key,
      title,
      () =>
        summary(
          title,
          "",
          detail,
          key === "offline" ? "WifiOff" : "CircleAlert",
        ) +
        go(
          to === "A1"
            ? "Войти|Sign in"
            : to === "W1"
              ? "К спискам|Watchlists"
              : "На главную|Home",
          to,
        ),
    );
});
