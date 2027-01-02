const q = new URLSearchParams(location.search),
  // A state keeps its number when another one leaves the list.
  s = Number(tabs[Number(q.get("state")) || 0][3].slice(1)),
  en = q.get("lang") === "en",
  r = (a, b) => (en ? b : a),
  h = DS.home;
document.documentElement.lang = en ? "en" : "ru";
document.documentElement.className =
  q.get("theme") === "dark" ? "dark" : "light";
const today = r("Сегодня", "Today"),
  sections = r("Разделы", "Sections"),
  work = r("Тренировки", "Workouts"),
  watch = r("Киносписки", "Watchlists"),
  health = r("Здоровье", "Health"),
  cancel = r("Отмена", "Cancel"),
  save = r("Сохранить", "Save"),
  open = r("Открыть", "Open"),
  order = (s >= 16 && s <= 19) || s === 31;
const menu = [
  [today, "House"],
  [watch, "Clapperboard"],
  [work, "Dumbbell"],
  [health, "Activity"],
  [r("Траты", "Expenses"), "Wallet"],
  [r("Дом и кухня", "Home and kitchen"), "Refrigerator"],
  [r("Личные дела", "Errands"), "ListTodo"],
  [sections, "Inbox"],
];
const main = document.querySelector("main");
main.insertAdjacentHTML(
  "beforebegin",
  '<nav id="rail"><header>' +
    DS.brand() +
    "</header>" +
    menu
      .map(([title, k], i) =>
        h(
          i === (order ? 2 : 0) ? "menu.active" : "menu.default",
          title,
          k,
          order && i === 2 ? "workouts" : "",
        ),
      )
      .join("") +
    h("menu.default", r("Профиль", "Profile"), "UserRound") +
    "</nav>",
);
if (!order)
  main.insertAdjacentHTML("afterend", h("bar.bottom", today, sections));
const btn = (id, label, kind = "primary") => DS.button(id, label, kind),
  title = (t) => h("group.title", t),
  summary = (icon, a, b) => h("summary." + icon, a, b);
const strength = r("Силовая тренировка", "Strength training"),
  morning = r("Утренняя зарядка", "Morning stretches"),
  // Every activity is one kind of thing. The member names it, the schedule tells it apart.
  routine = r("Каждый день", "Every day"),
  program = r("Пн, ср, пт", "Mon, Wed, Fri"),
  start = r("Начать", "Start"),
  skip = r("Пропустить", "Skip"),
  more = r("Ещё", "More"),
  body = r("Записать вес", "Log weight"),
  cont = r("Продолжить", "Continue"),
  ready = r("Готово", "Done");
const movie = r("Дальний берег", "Distant Shore"),
  season = r("Сезон 2 · Серия 4", "Season 2 · Episode 4"),
  now = r("Продолжим просмотр?", "Keep watching?"),
  unrated = r("Оценить просмотренное", "Rate watched titles"),
  ratings = r("3 фильма без оценки", "3 unrated movies"),
  invite = r("Приглашение в киносписок", "Watchlist invitation"),
  club = r("Мира · Вечер кино", "Mira · Movie night");
const inv = h("task.watchlist", invite, club, "Mail");
const feed = [
  [
    "ListPlus",
    r("Мира добавила «Дальний берег»", "Mira added Distant Shore"),
    r("Вечер кино", "Movie night"),
    "14:20",
  ],
  [
    "Star",
    r("Лев оценил «Северный ветер»", "Leo rated North Wind"),
    r("8 из 10 · Выходные", "8 out of 10 · Weekend"),
    "12:05",
  ],
  [
    "CircleCheck",
    r("Мира посмотрела «Орбиту»", "Mira finished Orbit"),
    r("Вечер кино", "Movie night"),
    "10:40",
  ],
  [
    "Play",
    r("Лев начал «Летний дождь»", "Leo started Summer Rain"),
    r("Выходные", "Weekend"),
    "09:30",
  ],
  [
    "CheckCheck",
    r("Мира отметила новую серию", "Mira marked an episode watched"),
    movie + " · S2 E4",
    "08:15",
  ],
];
let hero = "",
  cards = "",
  events = "",
  dialog = "";
const list = (n = 3) =>
  title(r("События", "Activity")) +
  '<div class="events">' +
  feed
    .slice(0, n)
    .map(([k, ...args]) => h("event", k, ...args))
    .join("") +
  "</div>";
const plan = (practice = false, resume = false) =>
  h(
    "hero.workouts" + (resume ? "" : "Plan"),
    practice ? routine : r("Сила · Неделя 3", "Strength · Week 3"),
    practice
      ? morning
      : s === 23
        ? r(
            "Силовая тренировка для мышц спины и плечевого пояса с дополнительной разминкой, растяжкой и упражнениями на координацию",
            "Strength training for the back and shoulders with an extended warm-up, stretching, balance work and a few coordination drills",
          )
        : r("Спина и плечи", "Back and shoulders"),
    resume
      ? r("Выполнено 8 из 15 подходов", "8 of 15 sets complete")
      : practice
        ? r("Короткая или полная версия", "Short or full version")
        : r("5 упражнений · 15 подходов", "5 exercises · 15 sets"),
    resume ? cont : start,
    resume ? "" : skip,
    more,
    practice ? "Activity" : "Dumbbell",
  );
// Reminders of the sections, the most important first. The dots of each open its actions.
const act = r("Действия", "Actions"),
  notNow = r("Не сейчас", "Not now"),
  menuOf = "today.html#H1.remindMenu";
const reminders = {
  weight: (detail = r("Последняя запись вчера", "Last recorded yesterday")) =>
    h("reminder.row", "health", body, detail, "Scale", act, "journey.html?from=today#Z.history.add", menuOf),
  film: () =>
    h("reminder.row", "watchlist", now, movie + " · " + season, "poster", act, "", menuOf),
  rating: () =>
    h("reminder.row", "watchlist", unrated, ratings, "Star", act, "today.html#H1.rating", menuOf),
};
const remind = (...names) =>
  title(r("Напоминания", "Reminders")) +
  names.map((name) => reminders[name]()).join("");
const leading = (html) =>
  html
    .replace('class="hm-hero ', 'class="hm-hero reminder ')
    .replace('id="hEllipsis"', 'id="hEllipsis" data-preview="' + menuOf + '"');
const leadingFilm = () =>
  leading(
    h("reminder.film", now, movie, season, r("Открыть «Смотрим»", "Open Watching"), notNow, act),
  );
const go = (tone, a, b, c, d = open, glyph) =>
  h("hero." + tone, a, b, c, d, "", more, glyph);
const tryAgain = btn("retry", r("Повторить", "Retry"));
if (order) {
  const names = [
    strength,
    morning,
    r("Координация", "Coordination"),
    r("Растяжка", "Stretching"),
  ];
  const ids = s === 16 ? [0, 1, 2, 3] : [1, 0, 2, 3];
  cards =
    "<p>" +
    r(
      "Перетащите строки или используйте стрелки. Тренировка, которая выше в списке, каждый день идёт на «Сегодня» первой.",
      "Drag rows or use the arrows. Every day the workout that is higher on this list goes first on Today.",
    ) +
    "</p>";
  if (s === 19)
    cards +=
      '<p class="bad" role="alert">' +
      r(
        "Не удалось сохранить. Проверьте соединение и повторите.",
        "Could not save. Check your connection and try again.",
      ) +
      "</p>";
  cards += ids
    .map((id, i) =>
      h(
        "sort." +
          (i === 0
            ? s === 17
              ? "drag"
              : "first"
            : i === 3
              ? "last"
              : "middle"),
        names[id],
        id % 2 ? routine : program,
        r("Выше", "Move up"),
        r("Ниже", "Move down"),
        r("Перетащить", "Drag"),
      )
        .replace(s === 18 && !i ? "workouts first" : /$^/, "workouts first dropped")
        .replaceAll('id="middleChevron', 'id="row' + i + "Chevron"),
    )
    .join("");
  if (s === 31)
    dialog = h(
      "member.save",
      r("Сохранить изменения?", "Save changes?"),
      r("Новый порядок ещё не сохранён.", "The new order isn’t saved yet."),
      save,
      r("Не сохранять", "Don’t save"),
    ).replace(/class="(primary|soft)"/g, 'class="$1 workouts"');
} else
  switch (s) {
    case 2:
      cards =
        title(r("С чего начнём?", "Where shall we start?")) +
        h(
          "task.workouts",
          r("Настроить тренировки", "Set up workouts"),
          r("Взять пример или составить свой план", "Use a sample or build a plan"),
        ) +
        h(
          "task.watchlist",
          r("Настроить киносписки", "Set up watchlists"),
          r(
            "Создать список или принять приглашение",
            "Create a list or accept an invitation",
          ),
        );
      break;
    case 3:
      cards =
        summary(
          "Inbox",
          r("Выберите разделы", "Choose your sections"),
          r(
            "Здесь появятся задачи из подключённых разделов.",
            "Tasks from your enabled sections will appear here.",
          ),
        ) + btn("choose", r("Открыть разделы", "Browse sections"));
      break;
    case 4:
    case 5:
      cards = summary(
        "CircleCheck",
        r("На сегодня всё", "All done for today"),
        s === 5
          ? r(
              "На завтра пока ничего не запланировано.",
              "Nothing planned for tomorrow yet.",
            )
          : r("Можно отдохнуть.", "Time to relax."),
      );
      if (s === 4)
        cards +=
          title(r("Завтра", "Tomorrow")) +
          [morning, strength, r("Растяжка", "Stretching")]
            .map((v, i) => h("summary.line", v, i + 1))
            .join("");
      break;
    // Rating is one tap per film, so it opens over Today instead of a page.
    case 12:
      hero = leadingFilm();
      cards = remind("rating");
      events = list();
      dialog = h(
        "sheet",
        r("Быстрая оценка<small>1 из 3</small>", "Quick rating<small>1 of 3</small>"),
        h("journey.record", r("Шарада", "Charade"), "1963", r("Комедия · Детектив", "Comedy · Mystery")) +
          h("journey.scale") +
          '<div class="app-pair">' +
          DS.button("previousFilm", r("Назад", "Back"), "ghost").replace(
            "<button",
            "<button disabled",
          ) +
          DS.button("skipFilm", r("Пропустить", "Skip"), "soft") +
          "</div>",
        r("Закрыть", "Close"),
      ).replace('class="app-sheet"', 'class="app-sheet watchlist"');
      break;
    case 13:
    case 29:
    case 30:
    case 35:
      hero = go(
        "watchlist",
        invite,
        r("Вечер кино", "Movie night"),
        r("Мира приглашает вас в список", "Mira invited you to a watchlist"),
        r("Посмотреть", "Review"),
        "Mail",
      );
      cards = remind("weight", "film");
      break;
    // With a workout planned an invitation is the first row under it.
    case 38:
    case 39:
      hero = plan();
      cards = inv + remind("film");
      break;
    case 15:
      cards = list(5);
      break;
    case 20:
      cards =
        title(r("Загружаем задачи…", "Loading tasks…")) +
        h("task.loading").repeat(3);
      break;
    case 21:
      cards =
        summary(
          "CircleAlert",
          r("Не удалось загрузить задачи", "Could not load tasks"),
          r(
            "Проверьте подключение к интернету.",
            "Check your internet connection.",
          ),
        ) + tryAgain;
      break;
    // The page itself threw while it was drawn. The menu keeps working.
    case 37:
      cards =
        summary(
          "CircleAlert",
          r("Страница сломалась", "This page broke"),
          r(
            "Обычно помогает обновление. Ваши записи на месте, неотправленные отметки тоже.",
            "Reloading usually helps. Your records are safe, and so are the marks not sent yet.",
          ),
        ) +
        DS.button("reload", r("Обновить страницу", "Reload the page"), "primary");
      break;
    case 22:
      cards =
        summary(
          "WifiOff",
          r("Нет сети", "You’re offline"),
          r(
            "Сохранённые занятия доступны в тренировках.",
            "Saved sessions are available in Workouts.",
          ),
        ) +
        btn("work", work) +
        btn("retry", r("Повторить", "Retry"), "soft");
      break;
    case 24:
    case 27:
      hero = plan(true);
      cards =
        DS.toast(
          s === 24
            ? r("Тренировка завершена", "Workout complete")
            : r("Пропуск отмечен", "Workout skipped"),
          {
            tone: "workouts",
            action: s === 24 ? "" : r("Отменить", "Undo"),
          },
        ) + remind("film");
      events = list();
      break;
    case 26:
    case 41:
      hero = plan();
      cards =
        DS.toast(
          s === 26
            ? r("Вы в списке «Вечер кино»", "You joined Movie night")
            : r("Приглашение отклонено", "Invitation declined"),
          { tone: "watchlist" },
        ) +
        remind("weight", "film");
      break;
    // Reminders (states 42 and on). They stand under the tasks of the day. Without a task the
    // most important one leads the page.
    case 42:
    case 45:
    case 46:
    case 47:
    case 48:
    case 49:
      hero = plan();
      cards = [47, 48].includes(s)
        ? remind("film", "rating")
        : title(r("Напоминания", "Reminders")) +
          reminders.weight(
            s === 46 ? r("Последняя запись 7 июня", "Last recorded June 7") : undefined,
          ) +
          reminders.film() +
          reminders.rating();
      if (s === 45 || s === 46) {
        const weekly = s === 46;
        dialog = h(
          "sheet",
          body,
          h("reminder.menu", "health", [
            [
              "CalendarDays",
              r("Напомнить завтра", "Remind me tomorrow"),
              r("Вернётся 15 июня", "Back on June 15"),
              "today.html#H1.remindLater",
            ],
            [
              "CalendarDays",
              r("Напомнить через неделю", "Remind me in a week"),
              r("Вернётся 21 июня", "Back on June 21"),
              "today.html#H1.remindLater",
            ],
            // A daily one has no "this time": it is the same as tomorrow.
            ...(weekly
              ? [
                  [
                    "SkipForward",
                    r("Пропустить в этот раз", "Skip this time"),
                    r("Следующее 21 июня, по расписанию", "Next on June 21, as scheduled"),
                    "today.html#H1.remindLater",
                  ],
                ]
              : []),
            [
              "Settings",
              r("Настроить", "Adjust"),
              weekly
                ? r("Раз в неделю · Высокая важность", "Every week · High importance")
                : r("Каждый день · Высокая важность", "Every day · High importance"),
              "profile.html#PROFILE.reminders.daily",
            ],
            [
              "BellOff",
              r("Отключить", "Switch off"),
              r("Включить можно в профиле", "Switch it on again in the profile"),
              "today.html#H1.remindOff",
            ],
          ]) + DS.button("cancel", cancel, "ghost"),
        );
      }
      if (s === 47 || s === 48)
        cards =
          DS.toast(
            s === 47
              ? r("Напомним завтра", "We’ll remind you tomorrow")
              : r("Напоминание отключено", "Reminder switched off"),
            {
              glyph: s === 47 ? "Bell" : "BellOff",
              tone: "health",
              action: r("Отменить", "Undo"),
            },
          ) + cards;
      if (s === 49)
        cards =
          DS.toast(
            r("Не удалось отложить. Проверьте сеть.", "Couldn’t put it off. Check your connection."),
            { glyph: "CircleAlert", tone: "health", action: r("Повторить", "Retry") },
          ) + cards;
      break;
    // Expenses remind of the statement on its day and of receipts after a pause.
    case 51:
      hero = plan();
      cards =
        title(r("Напоминания", "Reminders")) +
        reminders.weight() +
        h("reminder.row", "expenses", r("Загрузить выписку", "Upload a statement"), r("Последняя загружена 2 мая", "The last one was uploaded on May 2"), "FileUp", act, "journey.html#EXP.upload", menuOf) +
        h("reminder.row", "expenses", r("Добавить новые чеки", "Add new receipts"), r("Последний добавлен 7 дней назад", "The last one was added 7 days ago"), "Camera", act, "journey.html#EXP.add", menuOf);
      break;
    // Home and kitchen reminds of what spoils, of purchases to sort out, of the shop and of what
    // was not bought for longer than usual: that one is answered right here.
    case 52:
    case 57: {
      const oats = r("Овсяные хлопья", "Oat flakes");
      hero = plan();
      cards =
        title(r("Напоминания", "Reminders")) +
        h("reminder.row", "storage", r("Куриное филе", "Chicken fillet"), r("Годен до: 15 июня", "Good until June 15"), "Timer", act, "journey.html#STO.menu", menuOf) +
        h("reminder.row", "storage", r("Разобрать покупки", "Say what you bought"), r("6 покупок из чеков", "6 purchases of receipts"), "ReceiptText", act, "journey.html#STO.receipts", menuOf) +
        h("reminder.row", "storage", r("Пора в магазин", "Time to go shopping"), r("3 товара заканчиваются", "3 products are running out"), "Cart", act, "journey.html#STO.buy", menuOf) +
        h("reminder.row", "storage", oats, r("Давно не покупали. Ещё есть?", "Not bought for a while. Any left?"), "PackageSearch", act, "today.html#H1.storageCheck", menuOf);
      if (s === 57)
        dialog = h(
          "sheet",
          r("Ещё есть дома?", "Is there any left at home?"),
          h(
            "storage.question",
            oats,
            r("Обычно 800 г раз в месяц, последний раз 40 дней назад. Ещё есть?", "Usually 800 g once a month, last time 40 days ago. Is there any left?"),
            [
              [r("Есть", "Yes")],
              [r("Закончилось", "Run out")],
              [r("Больше не нужно", "Not needed any more")],
            ],
          ),
          r("Закрыть", "Close"),
        ).replace('class="app-sheet"', 'class="app-sheet storage"');
      break;
    }
    // Errands remind by their day and importance. What a friend asks for says only how much.
    case 58:
      hero = plan();
      cards =
        title(r("Напоминания", "Reminders")) +
        h("reminder.row", "personal", r("Продлить страховку", "Renew the insurance"), r("Срок завтра", "Due tomorrow"), "ListTodo", act, "journey.html#PER.errand", menuOf) +
        h("reminder.row", "personal", r("Передать показания счётчиков", "Send the meter readings"), r("Срок вчера", "Due yesterday"), "ListTodo", act, "journey.html#PER.errand", menuOf) +
        h("reminder.row", "personal", r("Друг поручил вам дело", "A friend has given you an errand"), r("1 дело ждёт ответа", "1 errand waits for your answer"), "ListTodo", act, "journey.html#PER.given", menuOf);
      break;
    // The plan of the day leads Today: what is on now, what comes soon, or the only thing left.
    case 59:
    case 60:
    case 61:
      hero = (
        s === 59
          ? go("personal", r("Сейчас, до 15:30", "Now, until 15:30"), r("Отвезти маму к врачу", "Take mum to the doctor"), r("Личные дела · 30 мин · Следом в 19:45: Приготовить: Паста с курицей", "Errands · 30 min · Then at 19:45: Cook: Chicken pasta"), ready)
          : s === 60
            ? go("storage", r("Через 25 минут", "In 25 minutes"), r("Приготовить: Паста с курицей", "Cook: Chicken pasta"), r("Дом и кухня · 45 мин", "Home and kitchen · 45 min"), open)
            : go("personal", r("На сегодня", "For today"), r("Полить цветы", "Water the flowers"), r("Личные дела · 10 мин", "Errands · 10 min"), ready)
      ).replace('id="hEllipsis"', 'id="hEllipsis" data-preview="journey.html?from=today#PLAN.item"');
      cards =
        s === 61
          ? summary("CircleCheck", r("Больше ничего не ждёт", "Nothing else is waiting"), r("Других дел и напоминаний нет.", "No other tasks or reminders today."))
          : remind("weight", "film");
      if (s === 59) events = list(3);
      break;
    // Somebody wants to be friends: one person is answered right here, several on the page of
    // friends. Without other tasks the request stands alone.
    case 53:
    case 54:
    case 55:
    case 56: {
      const wanted =
        s === 54
          ? h("task.primary", r("У вас есть запросы в друзья", "You have friend requests"), r("3 запроса", "3 requests"), "UsersRound").replace(
              "<button",
              '<button data-preview="profile.html#PROFILE.friends.several"',
            )
          : h(
              "journey.panel",
              h(
                "journey.memberAsks",
                r("Лев Орлов", "Leo Marsh"),
                r("Хочет дружить", "Wants to be friends"),
                7,
                r("Принять", "Accept"),
                r("Отклонить", "Decline"),
                "today.html#H1.friendsDone",
                "today.html#H1.reminders",
              ),
            );
      if (s !== 56) hero = plan();
      cards =
        s === 55
          ? DS.toast(r("Теперь вы друзья", "You’re friends now")) + remind("weight", "film")
          : s === 56
            ? wanted
            : wanted + remind("weight", "film");
      break;
    }
    case 43:
      hero = leading(
        h(
          "hero.health",
          health,
          body,
          r("Последняя запись вчера", "Last recorded yesterday"),
          r("Записать", "Log weight"),
          notNow,
          act,
          "Scale",
        ),
      );
      cards = remind("film", "rating");
      break;
    case 44:
    case 50:
      hero = leadingFilm();
      cards = remind("rating");
      if (s === 50)
        cards =
          DS.toast(r("Вес записан", "Weight logged"), { tone: "health" }) + cards;
      break;
    default:
      if (s !== 1) hero = plan(s === 6 || s === 8, s === 7);
      cards = s === 6 ? inv + remind("film") : remind("weight", "film");
      events = list(s === 1 ? 5 : 3);
      const news = {
        28: [
          r("Вышла новая версия", "A new version is ready"),
          r("Обновить", "Reload"),
        ],
        // Asked once per time zone of the device. The change is confirmed by a toast. Cities
        // follow a colon: the site cannot decline a name.
        32: [
          r(
            "Пояс устройства: Лондон. Дни считаются по поясу профиля: Берлин.",
            "Device time zone: London. Your days follow the one in your profile: Berlin.",
          ),
          r("Сменить", "Switch"),
        ],
        34: [
          r(
            "Запись от 11 июня не отправлена: прошло больше 48 часов",
            "The June 11 record was not sent: more than 48 hours passed",
          ),
          r("Проверить", "Check"),
        ],
      }[s];
      // Signing in within 30 days cancels the deletion of the account by itself.
      if (s === 36)
        cards =
          DS.toast(
            r("Удаление аккаунта отменено", "Account deletion cancelled"),
          ) + cards;
      if (news) cards = h("banner", ...news, r("Закрыть", "Close")) + cards;
      if (s === 8 || s === 9) {
        const opts =
          s === 8
            ? [
                r("Короткая · 5 минут", "Short · 5 min"),
                r("Полная · 12 минут", "Full · 12 min"),
              ]
            : [];
        dialog = h(
          "dialog.options",
          s === 8
            ? r("Выберите версию", "Choose a version")
            : r("Почему пропускаем?", "Why skip it?"),
          (s === 9 ? h("reasons", en) : "") +
            opts
              .map((v, i) => DS.button("opt" + i, v, "soft", "", "workouts"))
              .join("") + DS.button("cancel", cancel, "ghost"),
        );
      }
  }
// An invitation opens over Today. The sign-in screens are only for people without an account.
// Not now keeps a link for later. An invitation addressed to a member is answered: join or
// decline, and closing the window leaves it on Today.
if (s === 29 || s === 39)
  dialog = h(
    "dialog.invite",
    r("«Вечер кино»", "Movie night"),
    r("Мира приглашает вас в киносписок", "Mira invites you to a watchlist"),
    r(
      "Участники увидят ваше имя, никнейм, аватар и оценки.",
      "Members will see your name, username, avatar and ratings.",
    ),
    DS.button("join", r("Присоединиться", "Join"), "primary") +
      DS.button(
        "later",
        s === 29 ? r("Не сейчас", "Not now") : r("Отклонить", "Decline"),
        "ghost",
      ),
  );
if (s === 30)
  dialog = h(
    "dialog.invite",
    r("Приглашение не работает", "This invitation has ended"),
    "",
    r(
      "Срок истёк или ссылку уже использовали. Попросите прислать новую.",
      "It expired or was already used. Ask for a new one.",
    ),
    DS.button("ok", r("Понятно", "Got it"), "primary"),
    0,
  );
if (s === 35)
  dialog = h(
    "dialog.invite",
    r("«Вечер кино»", "Movie night"),
    r("Вы уже в этом списке", "You’re already a member"),
    "",
    DS.button("openList", r("Открыть список", "Open the list"), "primary") +
      DS.button("close", r("Закрыть", "Close"), "ghost"),
  );
// A link to LifeBase brings in new people only.
if (s === 40)
  dialog = h(
    "dialog.invite",
    r("Вы уже в LifeBase", "You’re already in LifeBase"),
    r("Вас приглашает @mira_demo", "@mira_demo invites you"),
    r(
      "Ссылка осталась рабочей: её можно отправить тому, кого ещё нет в LifeBase.",
      "The link still works: send it to someone who isn’t in LifeBase yet.",
    ),
    DS.button("ok", r("Понятно", "Got it"), "primary"),
  ).replace(" watchlist", "");
// The bar is white. With a main task it takes the section's colour and collapses back.
const tone = order
  ? "workouts"
  : !hero
    ? "plain"
    : s === 43
      ? "health"
      : [12, 13, 29, 30, 35, 44, 50].includes(s)
        ? "watchlist"
        : s === 60
          ? "storage"
          : s === 59 || s === 61
            ? "personal"
            : "workouts";
const words = [r("Назад", "Back"), r("Закрыть", "Close"), r("Профиль", "Profile")];
const bar = DS.bar(
  order
    ? {
        tone,
        title: r("Порядок тренировок", "Order of workouts"),
        back: "PROG.list",
        close: "H1",
        words,
        tools:
          s === 16
            ? ""
            : s === 18
              ? h("save.busy", r("Сохраняем…", "Saving…"))
              : h("save.ready", save, "", s === 17),
      }
    : {
        tone,
        title: today,
        me: true,
        words,
        tools: DS.barIcon("plan", "PlanCheck", r("План дня", "Plan of the day")).replace("<button", '<button data-preview="journey.html?from=today#PLAN.day"'),
        offline:
          s === 33
            ? h(
                "offline",
                r("Нет сети", "You’re offline"),
                r("2 отметки отправятся сами", "2 changes will sync later"),
                "",
              )
            : "",
      },
);
main.innerHTML =
  bar +
  hero +
  '<div id="content"><div class="stack">' +
  cards +
  "</div>" +
  (events ? '<div class="stack">' + events + "</div>" : "") +
  "</div>" +
  dialog;
if (dialog) {
  const d = document.querySelector("dialog");
  d.showModal();
  d.querySelector("h1").focus();
  d.oncancel = (e) => e.preventDefault();
}

const topBar = main.querySelector(".app-bar");
if (hero)
  main.addEventListener("scroll", () => {
    const away =
      main.scrollTop > main.querySelector(".hm-hero").offsetHeight - 8;
    topBar.classList.toggle("plain", away);
    topBar.classList.toggle(tone, !away);
  });
for (const el of main.querySelectorAll(".hm-item,.hm-hero")) {
  const dest = el.textContent.includes(unrated)
    ? "today.html#H1.rating"
    : el.textContent.includes(body)
      ? "journey.html?from=today#Z.history.add"
      : el.textContent.includes(invite)
        ? "today.html#H1.answer"
        : null;
  if (dest) el.dataset.preview = dest;
}
if (q.has("pick")) {
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
}
