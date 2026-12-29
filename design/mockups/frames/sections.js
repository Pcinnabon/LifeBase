(() => {
  const q = new URLSearchParams(location.search),
    // A state keeps its number when another one leaves the list.
    s = +tabs[+q.get("state") || 0][3].slice(1),
    en = q.get("lang") === "en",
    r = (a, b) => (en ? b : a),
    h = DS.home;
  document.documentElement.lang = en ? "en" : "ru";
  document.documentElement.className =
    q.get("theme") === "dark" ? "dark" : "light";
  const main = document.querySelector("main"),
    today = r("Сегодня", "Today"),
    catalog = r("Разделы", "Sections"),
    work = r("Тренировки", "Workouts"),
    film = r("Киносписки", "Watchlists"),
    health = r("Здоровье", "Health"),
    skip = r("Пропустить", "Skip"),
    save = r("Сохранить", "Save"),
    cancel = r("Отмена", "Cancel"),
    off = r("Отключить", "Disable"),
    retry = r("Повторить", "Retry"),
    morning = r("Зарядка", "Morning routine"),
    tennis = r("Тренировка по теннису", "Tennis training"),
    club = r("Вечер кино", "Movie night"),
    weight = r("Вес, кг", "Weight, kg"),
    schedule = r("Пн, ср, пт", "Mon, Wed, Fri");
  const data = [
    [
      "workouts",
      work,
      "Dumbbell",
      r("Занятия, расписание и прогресс", "Sessions, schedule and progress"),
    ],
    [
      "watchlist",
      film,
      "Clapperboard",
      r("Личные и общие киносписки", "Personal and shared watchlists"),
    ],
    [
      "health",
      health,
      "Activity",
      r("Вес, цель и история измерений", "Weight, goal and history"),
    ],
    [
      "expenses",
      r("Траты", "Expenses"),
      "Wallet",
      r("Выписки, чеки и на что уходят деньги", "Statements, receipts and where the money goes"),
    ],
    [
      "storage",
      r("Дом и кухня", "Home and kitchen"),
      "Refrigerator",
      r("Запасы, покупки, меню и рецепты", "Food at home, shopping, menu and recipes"),
    ],
    [
      "personal",
      r("Личные дела", "Errands"),
      "ListTodo",
      r("Дела, метки, повторы и поручения друзьям", "To-dos, labels, repeats and errands for friends"),
    ],
  ];
  const cat = [0, 1, 2, 10, 12, 13, 15, 16, 17, 18, 19, 25, 26, 27, 28, 29].includes(s);
  const enabled =
    s === 1
      ? []
      : s === 13
        ? [1, 2]
        : s === 26
          ? [0, 2]
          : [0, 10, 15, 16].includes(s)
            ? [0, 1]
            : s === 27
              ? [0, 1, 2]
              : s === 28
                ? [0, 1, 2, 3]
                : s === 29
                  ? [0, 1, 2, 3, 4]
                  : [0, 1, 2, 3, 4, 5];
  const menu = [
    [today, "House"],
    ...[1, 0, 2, 3, 4, 5]
      .filter((i) => enabled.includes(i))
      .map((i) => data[i].slice(1, 3)),
    [catalog, "Inbox"],
  ];
  const section = s === 5
    ? 1
    : [7, 9, 20, 21, 22].includes(s)
      ? 2
      : 0;
  main.insertAdjacentHTML(
    "beforebegin",
    '<nav id="rail"><header>' +
      DS.brand() +
      "</header>" +
      menu
        .map(([label, k]) =>
          h(
            label === (cat ? catalog : data[section][1])
              ? "menu.active"
              : "menu.default",
            label,
            k,
            !cat && label === data[section][1] ? data[section][0] : "",
          ),
        )
        .join("") +
      h("menu.default", r("Профиль", "Profile"), "UserRound") +
      "</nav>",
  );
  if (cat)
    main.insertAdjacentHTML("afterend", h("bar.bottom", today, catalog, true));
  const title = (t) => h("group.title", t),
    btn = (t, id = "skip") =>
      cat
        ? DS.button(id, t, "soft")
        : h("action." + data[section][0] + "Soft", t, id),
    start = (t, id = "next") =>
      DS.button(id, t, "primary", "", data[section][0]);
  const field = (k, label, v = "", bad = false) =>
    DS.field(k, label, 80)
      .replace(
        "<input",
        '<input value="' + v + '" ' + (bad ? 'aria-invalid="true"' : ""),
      )
      .replace(' aria-describedby="' + k + 'Hint"', "");
  const info = (t, error = false) =>
    "<p " +
    (error ? 'class="bad" ' : "") +
    'data-ds="text.' +
    (error ? "error" : "body") +
    '">' +
    t +
    "</p>";
  const task = (i, label, d, g) => h("task." + data[i][0], label, d, g);
  const cards = (list, on) =>
    list
      .map((i) => {
        const [tone, name, , desc] = data[i],
          resume = s === 10 && !i;
        return h(
          (resume || on ? "enabled" : "available") + "." + tone,
          name +
            (tone === "expenses"
              ? " " + h("badge.trial", r("Тестовый режим", "Beta"))
              : ""),
          resume ? r("Продолжить настройку", "Continue setup") : desc,
          r("Включить", "Enable"),
          off,
          resume || on ? "" : failure,
        );
      })
      .join("");
  // The reason sits in the card of the section, its button tries again.
  const failure =
    s === 15
      ? r("Не удалось включить «Здоровье».", "Could not enable Health.")
      : "";
  const offline =
    s === 16
      ? h(
          "offline",
          r("Нет сети", "You’re offline"),
          r(
            "Подключитесь, чтобы включить раздел",
            "Reconnect to enable this section",
          ),
          r("Обновить", "Refresh"),
        )
      : "";
  let body = "",
    modal = "";
  if (cat) {
    const rest = data.map((_, i) => i).filter((i) => !enabled.includes(i));
    body =
      (enabled.length
        ? title(r("Мои разделы", "My sections")) + cards(enabled, true)
        : "") +
      (rest.length
        ? title(r("Доступные", "Available")) + cards(rest, false)
        : "");
    if (s === 17) body = h("task.loading").repeat(3);
    if ([12, 18, 19, 25].includes(s)) {
      const i = s === 18 ? 1 : s === 19 ? 2 : 0;
      const explanation = [
        r(
          "Расписание продолжит действовать. Пропущенные занятия повлияют на статистику и серии.",
          "Your schedule will stay active. Missed sessions will affect statistics and streaks.",
        ),
        r(
          "Вы останетесь участником общих списков.",
          "You will remain a member of shared lists.",
        ),
        r(
          "История веса и цель сохранятся.",
          "Your weight history and goal will be kept.",
        ),
      ][i];
      modal = h(
        "dialog.options",
        r("Отключить «" + data[i][1] + "»?", "Disable " + data[i][1] + "?"),
        info(
          r(
            "Раздел исчезнет из меню и с экрана «Сегодня». Данные сохранятся. ",
            "The section will disappear from the menu and Today. Your data will be kept. ",
          ) + explanation,
        ) +
          (s === 25
            ? info(
                r("Не удалось отключить раздел.", "Could not disable section."),
                true,
              )
            : "") +
          DS.button("disableSection", s === 25 ? retry : off, "primary") +
          DS.button("cancel", cancel, "ghost"),
      );
    }
  } else
    switch (s) {
      case 3:
        body =
          title(r("С чего начнём?", "Where would you like to start?")) +
          info(
            r(
              "Выберите пример. Название и упражнения можно изменить.",
              "Choose an example. You can change its name and exercises.",
            ),
          ) +
          task(
            0,
            morning,
            r("5 минут · 4 упражнения", "5 min · 4 exercises"),
            "Activity",
          ) +
          task(
            0,
            r("Воркаут", "Workout"),
            r("30 минут · 6 упражнений", "30 min · 6 exercises"),
          ) +
          task(
            0,
            tennis,
            r("45 минут · 8 упражнений", "45 min · 8 exercises"),
          ) +
          DS.button("skip", skip, "ghost");
        break;
      case 4:
        body =
          title(r("Когда заниматься?", "When will you train?")) +
          field("name", r("Название", "Name"), tennis) +
          info(r("Дни недели", "Days of the week")) +
          h(
            "week.days",
            en ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] : undefined,
          ) +
          field(
            "date",
            r("Дата начала", "Start date"),
            r("21.12.2026", "Dec 21, 2026"),
          ) +
          start(save) +
          DS.button("skip", skip, "ghost");
        break;
      case 5:
        body =
          h(
            "summary.MovieNight",
            r("Первый киносписок", "Your first watchlist"),
            r(
              "Создайте свой или откройте ссылку-приглашение от друга.",
              "Create your own or open an invitation link from a friend.",
            ),
          ) +
          field("list", r("Название списка", "List name"), club) +
          start(r("Создать список", "Create list")) +
          DS.button("skip", skip, "ghost");
        break;
      case 7:
      case 20:
      case 21:
      case 22:
        body =
          title(
            r("Запишите вес", "Log your weight"),
          ) +
          field(
            "weight",
            weight,
            s === 20 ? "0" : r("72,4", "72.4"),
            s === 20,
          ) +
          (s === 20
            ? info(
                r(
                  "Вес должен быть больше нуля.",
                  "Weight must be greater than zero.",
                ),
                true,
              )
            : "") +
          field("goal", r("Цель, кг · необязательно", "Goal, kg · optional")) +
          (s === 21
            ? info(
                r(
                  "Не удалось сохранить. Введённые данные остались в форме.",
                  "Could not save. Your entries are still here.",
                ),
                true,
              )
            : "") +
          (s === 22
            ? DS.button(
                "next",
                r("Сохраняем…", "Saving…"),
                "primary",
                "",
                "health",
                true,
              )
            : start(s === 21 ? retry : save)) +
          DS.button("skip", skip, "ghost");
        break;
      case 9:
        body =
          DS.toast(
            r(
              "Вес сохранён. Запись веса автоматически включила раздел «Здоровье».",
              "Weight saved. Logging your weight automatically enabled Health.",
            ),
          ) + task(0, tennis, r("Начать занятие", "Start session"));
        break;
    }
  main.innerHTML =
    DS.bar({
      tone: cat ? "plain" : data[section][0],
      title: cat ? catalog : data[section][1],
      me: cat,
      close: cat ? "" : "C1",
      offline,
      words: [r("Назад", "Back"), r("Закрыть", "Close"), r("Профиль", "Profile")],
    }) +
    '<div id="content"><div class="stack">' +
    body +
    "</div></div>" +
    modal;
  if (modal) {
    const d = document.querySelector("dialog");
    d.showModal();
    d.querySelector("h1").focus();
  }
  if (q.has("pick")) {
    const script = document.createElement("script");
    script.src = "../select.js";
    document.body.append(script);
  }
})();
