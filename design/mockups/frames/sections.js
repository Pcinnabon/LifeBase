(() => {
  const q = new URLSearchParams(location.search),
    s = +q.get("state"),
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
    film = r("Фильмы", "Movies"),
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
      r(
        "Занятия, расписание и прогресс",
        "Sessions, schedule and progress",
      ),
    ],
    [
      "watchlist",
      film,
      "Clapperboard",
      r(
        "Личные и общие киносписки",
        "Personal and shared watchlists",
      ),
    ],
    [
      "health",
      health,
      "Activity",
      r("Вес, цель и история измерений", "Weight, goal and history"),
    ],
  ];
  const cat = [0, 1, 2, 10, 12, 13, 15, 16, 17, 18, 19, 25].includes(s);
  const enabled =
    s === 1
      ? []
      : s === 13
        ? [1, 2]
        : s === 8
          ? [0, 1]
          : [0, 10, 15, 16].includes(s)
            ? [0, 1]
            : [0, 1, 2];
  const menu = [
    [today, "House"],
    ...enabled.map((i) => data[i].slice(1, 3)),
    [catalog, "Inbox"],
  ];
  const section = [5, 6, 23].includes(s)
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
            "menu." +
              (label === (cat ? catalog : data[section][1])
                ? cat
                  ? "active"
                  : data[section][0]
                : "default"),
            label,
            k,
          ),
        )
        .join("") +
      "</nav>",
  );
  if (cat)
    main.insertAdjacentHTML("afterend", h("bar.catalog", today, catalog));
  const title = (t) => h("group.title", t),
    btn = (t, id = "skip") =>
      cat
        ? DS.button(id, t, "soft")
        : h("action." + data[section][0] + "Soft", t, id),
    start = (t, id = "next") => h("start." + data[section][0], t, id);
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
          (resume ? "resume" : on ? "enabled" : "available") + "." + tone,
          name,
          resume ? r("Продолжить настройку", "Continue setup") : desc,
          r("Включить", "Enable"),
          off,
        );
      })
      .join("");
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
    if (s === 15 || s === 16)
      body +=
        info(
          s === 15
            ? r(
                "Не удалось включить «Здоровье».",
                "Could not enable Health.",
              )
            : r(
                "Нет сети. Подключитесь, чтобы включить раздел.",
                "You’re offline. Reconnect to enable this section.",
              ),
          true,
        ) + btn(retry, "retry");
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
        r(
          "Отключить «" + data[i][1] + "»?",
          "Disable " + data[i][1] + "?",
        ),
        info(
          r(
            "Раздел исчезнет из меню и с экрана «Сегодня». Данные сохранятся. ",
            "The section will disappear from the menu and Today. Your data will be kept. ",
          ) + explanation,
        ) +
          (s === 25
            ? info(
                r(
                  "Не удалось отключить раздел.",
                  "Could not disable section.",
                ),
                true,
              )
            : "") +
          h("action.disable", s === 25 ? retry : off) +
          btn(cancel, "cancel"),
      );
    }
  } else
    switch (s) {
      case 3:
        body =
          title(
            r("С чего начнём?", "Where would you like to start?"),
          ) +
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
          btn(skip);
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
          btn(skip);
        break;
      case 5:
        body =
          h(
            "summary.MovieNight",
            r("Первый киносписок", "Your first watchlist"),
            r(
              "Создайте свой список или дождитесь приглашения в общий.",
              "Create your own list or wait for an invitation to a shared one.",
            ),
          ) +
          field("list", r("Название списка", "List name"), club) +
          start(r("Создать список", "Create list")) +
          btn(
            r("Ждать приглашения", "Wait for an invitation"),
            "wait",
          ) +
          btn(skip);
        break;
      case 6:
        body =
          h(
            "summary.MovieNight",
            r("Пока нет списков", "No lists yet"),
            r(
              "Приглашение появится на экране «Сегодня».",
              "Invitations will appear on Today.",
            ),
          ) + start(r("Создать список", "Create list"));
        break;
      case 7:
      case 8:
      case 20:
      case 21:
      case 22:
        body =
          title(
            s === 8
              ? r("Вес перед занятием", "Pre-workout weight")
              : r("Запишите вес", "Log your weight"),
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
          (s === 8
            ? ""
            : field(
                "goal",
                r("Цель, кг · необязательно", "Goal, kg · optional"),
              )) +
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
            ? h("pending.health", r("Сохраняем…", "Saving…"))
            : start(s === 21 ? retry : save)) +
          btn(skip);
        break;
      case 9:
        body =
          h(
            "notice.health",
            r(
              "Вес сохранён. Запись веса автоматически включила раздел «Здоровье».",
              "Weight saved. Logging your weight automatically enabled Health.",
            ),
          ) + task(0, tennis, r("Начать занятие", "Start session"));
        break;
      case 11:
        body =
          h(
            "summary.Inbox",
            r("Пока нет занятий", "No sessions yet"),
            r(
              "Добавьте занятие, когда будете готовы.",
              "Add a session when you’re ready.",
            ),
          ) + start(r("Добавить занятие", "Add session"));
        break;
      case 14:
      case 24:
        body =
          title(
            s === 14
              ? r("Мои занятия", "My sessions")
              : r("Занятие добавлено", "Session added"),
          ) +
          task(0, tennis, schedule) +
          (s === 14
            ? task(0, morning, r("Каждый день", "Every day"))
            : "");
        break;
      case 23:
        body =
          title(club) +
          info(
            r(
              "Список создан. Добавьте первый фильм.",
              "List created. Add your first movie.",
            ),
          ) +
          start(r("Добавить фильм", "Add movie"));
    }
  main.innerHTML =
    h(
      "bar." + (cat ? "compact" : "section"),
      cat ? catalog : data[section][1],
      r("Назад", "Back"),
      r("Закрыть", "Close"),
      r("Профиль", "Profile"),
      r("Тема", "Theme"),
    ) +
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
