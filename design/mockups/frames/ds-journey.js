// The catalogue and every journey render these very same functions.
(() => {
  const h = DS.home;
  function add(key, title, render, sheet = 6) {
    library["journey." + key] = [
      sheet,
      title,
      (...args) =>
        render(...args).replace(/^<(\w+)/, '<$1 data-ds="journey.' + key + '"'),
    ];
  }
  const view = (key, ...args) => h("journey." + key, ...args);
  add(
    "rail",
    "Навигация раздела",
    (tone = "health", en = false) =>
      '<div class="jr-rail"><header>' +
      DS.brand() +
      "</header>" +
      [
        ["primary", "Сегодня", "Today", "House", "H1"],
        ["watchlist", "Киносписки", "Watchlists", "Clapperboard", "W1"],
        ["workouts", "Тренировки", "Workouts", "Dumbbell", "TRAIN.today"],
        ["health", "Здоровье", "Health", "Activity", "Z.weight"],
        ["expenses", "Траты", "Expenses", "Wallet", "EXP.overview"],
        ["storage", "Дом и кухня", "Home and kitchen", "Refrigerator", "STO.overview"],
        ["sections", "Разделы", "Sections", "Inbox", "C1"],
        ["profile", "Профиль", "Profile", "UserRound", "PROFILE.root"],
      ]
        .map(([id, ru, eng, glyph, to]) =>
          h(
            "menu." + (id === tone ? "active" : "default"),
            en ? eng : ru,
            glyph,
          ).replace("<button", '<button data-jump="' + to + '"'),
        )
        .join("") +
      "</div>",
  );
  add(
    "panel",
    "Группа действий",
    (content = DS.notice("Готово")) =>
      '<div class="jr-panel">' + content + "</div>",
  );
  add(
    "row",
    "Значение",
    (name = "Подходы", value = "3 / 4") =>
      '<div class="jr-row"><span>' + name + "</span><b>" + value + "</b></div>",
  );
  add(
    "exercise",
    "Упражнение",
    (
      name = "Наклоны",
      dose = "3 × 10",
      facts = ["На каждую сторону", "Отдых 00:30"],
      tip = "Держите спину прямо.",
      sets = view("checked", "Подход 1", "10 повторов") +
        view("set", "Подход 2", "10 повторов"),
      to = "",
    ) =>
      '<div class="jr-panel jr-exercise"><header>' +
      "<h2>" +
      (to ? '<button data-jump="' + to + '">' + name + art.ChevronRight + "</button>" : name) +
      "</h2><b>" +
      dose +
      "</b></header>" +
      (facts.length
        ? '<ul class="jr-facts">' +
          facts.map((x) => "<li>" + x + "</li>").join("") +
          "</ul>"
        : "") +
      (tip ? "<p>" + tip + "</p>" : "") +
      "<div>" +
      sets +
      "</div></div>",
  );
  // The way an exercise is done. The figure moves its arms once, then rests.
  add(
    "picture",
    "Картинка упражнения",
    (name = "Жим гантелей") =>
      '<span class="jr-picture" role="img" aria-label="' +
      name +
      '"><svg viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
      '<path opacity=".35" d="M12 88h72"/><circle cx="48" cy="30" r="8"/><path d="M48 38v24m0 0-10 26m10-26 10 26"/>' +
      '<g class="lift"><path d="M48 44 34 34V18m14 26 14-10V18"/><path class="load" d="M26 18h16m12 0h16M26 13v10m16-10v10m12-10v10m16-10v10"/></g></svg></span>',
  );
  // An exercise done in one go is a single row: the box marks it, the name opens
  // its description, the time starts the timer.
  for (const [key, title, done] of [
    ["open", "Упражнение в один подход", false],
    ["done", "Упражнение в один подход · сделано", true],
  ])
    add(
      "single." + key,
      title,
      (name = "Ходьба", value = "02:00", detail = "", to = "", start = "", mark = "Отметить", next = "") =>
        '<div class="jr-single"><button class="jr-tick" aria-pressed="' +
        done +
        '" aria-label="' +
        mark +
        " · " +
        name +
        '"' +
        (next ? ' data-jump="' + next + '"' : "") +
        "><i>" +
        (done ? art.Check : "") +
        "</i></button>" +
        (to ? '<button class="jr-name" data-jump="' + to + '">' : '<div class="jr-name">') +
        "<b>" +
        name +
        (to ? art.ChevronRight : "") +
        "</b>" +
        (detail ? "<small>" + detail + "</small>" : "") +
        (to ? "</button>" : "</div>") +
        (start
          ? '<button class="jr-start" data-jump="' + start + '">' + value + "</button>"
          : "<span>" + value + "</span>") +
        "</div>",
    );
  // A plain line that opens something. Lines of one kind have no icons.
  add("line", "Строка без значка", (name = "Верх", detail = "Варианты А и Б") =>
    '<button class="hm-item jr-line"><span>' +
    name +
    "<small>" +
    detail +
    "</small></span>" +
    art.ChevronRight +
    "</button>",
  );
  // A stage in the editor: its name and whether it counts. A tap opens both.
  add(
    "stageEdit",
    "Этап в редакторе",
    (name = "Разогрев", detail = "Не влияет на зачёт", to = "") =>
      '<button class="jr-stageedit"' +
      (to ? ' data-jump="' + to + '"' : "") +
      "><b>" +
      name +
      "<small>" +
      detail +
      "</small></b>" +
      art.Pencil +
      "</button>",
  );
  // The load of an exercise, a row for each set. The only set cannot be removed.
  add(
    "setEdit",
    "Подходы и нагрузка",
    (
      cells = [
        ["", 1],
        ["Повторения", "12"],
        ["Вес, кг", "10"],
      ],
      n = 1,
      drop = "Удалить подход",
    ) =>
      '<div class="jr-setedit">' +
      cells
        .map(([label, value]) =>
          label
            ? '<input readonly aria-label="' + label + " · " + n + '" value="' + value + '">'
            : "<b>" + value + "</b>",
        )
        .join("") +
      (drop ? DS.button("drop" + n, art.Trash, "icon", drop + " " + n) : "<i></i>") +
      "</div>",
  );
  add(
    "setHead",
    "Шапка подходов",
    (words = ["Подход", "Повторения", "Вес, кг"]) =>
      '<div class="jr-setedit head">' + words.map((x) => "<small>" + x + "</small>").join("") + "<i></i></div>",
  );
  add(
    "step",
    "Шаг",
    (n = 1, title = "Скопируйте запрос", detail = "Он сам расспросит вас", content = "") =>
      '<div class="jr-step"><i>' +
      n +
      "</i><div><h2>" +
      title +
      "</h2>" +
      (detail ? "<p>" + detail + "</p>" : "") +
      content +
      "</div></div>",
  );
  add(
    "stepButton",
    "Шаг с кнопкой, которую нужно нажать",
    (n = 1, title = "Нажмите «Поделиться»", detail = "Кнопка внизу экрана", glyph = "Share") =>
      '<div class="jr-step guide">' +
      // Without a number it is one of several ways, not a step.
      (n ? "<i>" + n + "</i>" : "") +
      "<div><h2>" +
      title +
      "</h2>" +
      (detail ? "<p>" + detail + "</p>" : "") +
      "</div>" +
      (glyph ? "<span>" + art[glyph] + "</span>" : "") +
      "</div>",
  );
  add(
    "choices",
    "Варианты",
    (values = ["Пн", "Ср", "Пт"], selected = [0, 2]) =>
      '<div class="jr-choices">' +
      values.map((v, i) => DS.chip(v, selected.includes(i))).join("") +
      "</div>",
  );
  for (const on of [true, false]) {
    add(
      on ? "checked" : "set",
      on ? "Выполнено" : "Подход",
      (name = "Приседания", value = "10 × 12 кг") =>
        '<button class="jr-set" aria-pressed="' +
        on +
        '"><i>' +
        (on ? art.Check : "") +
        "</i><b>" +
        name +
        "</b><span>" +
        value +
        "</span></button>",
    );
  }
  // Made-up posters by title. Any other film gets the generic one.
  const posters = {
    charade: "Шарада|Charade|Невероятные|The Extraordinary",
    "phantom-opera": "Призрак оперы|The Phantom of the Opera",
    detour: "Объезд|Detour",
    "little-shop": "Магазинчик|The Little Shop",
    general: "Генерал|The General",
    "girl-friday": "Его девушка|His Girl",
    "plan-9": "План 9|Plan 9",
    "phantom-lady": "Леди-призрак|Phantom Lady",
    "northern-express": "Северный|Northern",
  };
  DS.poster = (name) => {
    const own = Object.keys(posters).find((key) =>
      posters[key].split("|").some((start) => name.startsWith(start)),
    );
    return own ? "../posters/" + own + ".svg" : "../poster.svg";
  };
  // Ten numbers on one ribbon. The chosen one is filled.
  for (const mode of ["scale", "locked", "correct"]) {
    add(
      mode,
      { scale: "Оценка", locked: "Ответ · 500 мс", correct: "Исправление" }[
        mode
      ],
      (score = mode === "scale" ? 0 : 8, to = "") =>
        '<div class="jr-scale">' +
        Array.from(
          { length: 10 },
          (_, i) =>
            '<button style="--soft-score:var(--rating-' +
            (i + 1) +
            "-container);--soft-contrast:var(--on-rating-" +
            (i + 1) +
            "-container);--score:var(--rating-" +
            (i + 1) +
            ");--contrast:var(--on-rating-" +
            (i + 1) +
            ')" aria-pressed="' +
            (i + 1 === score) +
            '" ' +
            (mode === "locked"
              ? "disabled"
              : to
                ? 'data-jump="' + to + '"'
                : "") +
            ">" +
            (i + 1) +
            "</button>",
        ).join("") +
        "</div>",
      3,
    );
  }
  add(
    "period",
    "Листание календаря",
    (title = "Июнь 2027", before = "Предыдущий", after = "Следующий") =>
      '<div class="jr-period">' +
      DS.button("before", art.ArrowLeft, "icon", before) +
      "<b>" +
      title +
      "</b>" +
      DS.button("after", art.ArrowRight, "icon", after) +
      "</div>",
  );
  add(
    "label",
    "Метка списка",
    (name = "На вечер", detail = "7 записей", color = "red") =>
      '<button class="jr-label"><span class="ds-chip" style="background:var(--label-' +
      color +
      "-container);color:var(--on-label-" +
      color +
      '-container)">' +
      name +
      "</span><small>" +
      detail +
      "</small>" +
      art.ChevronRight +
      "</button>",
  );
  // The line has the values it needs: a scale on the right, the latest weight at its point
  // and the goal as a dashed line at its own height. The scale always includes the goal.
  add(
    "trend",
    "Вес и цель",
    (
      labels = ["1 июн", "7 июн", "14 июн"],
      points = [[1, 73.6], [3, 73.3], [5, 73.4], [7, 73.1], [9, 72.8], [12, 72.6], [14, 72.4]],
      goal = ["Цель 70 кг", 70],
      latest = "72,4",
    ) => {
      const top = 74,
        low = goal ? goal[1] : 72,
        first = points[0],
        last = points[points.length - 1];
      const x = (day) => 4 + ((day - first[0]) / (last[0] - first[0])) * 280,
        y = (value) => 12 + ((top - value) / (top - low)) * 138;
      const line = points
        .map(([day, value], i) => (i ? "L" : "M") + x(day) + " " + y(value).toFixed(1))
        .join("");
      const scale = (goal ? [74, 72] : [74, 73, 72])
        .map(
          (value) =>
            '<path opacity=".2" d="M4 ' + y(value) + 'H288"/><text x="318" y="' +
            (y(value) + 4) + '" text-anchor="end">' + value + "</text>",
        )
        .join("");
      return (
        '<div class="jr-plot"><svg viewBox="0 0 320 158" fill="none" stroke="currentColor"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
        scale +
        '<path d="' + line + "V150H4Z" + '" fill="url(#fade)" stroke="none"/>' +
        (goal
          ? '<path class="goal" stroke-dasharray="6 5" d="M4 ' + y(goal[1]) + 'H316"/><text class="goal" x="4" y="' +
            (y(goal[1]) - 8) + '">' + goal[0] + "</text>"
          : "") +
        '<path d="' + line + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="' +
        x(last[0]) + '" cy="' + y(last[1]) + '" r="5" fill="currentColor"/><text class="now" x="' +
        (x(last[0]) + 4) + '" y="' + (y(last[1]) + 21) + '" text-anchor="end">' + latest +
        "</text></svg><div>" +
        labels.map((x) => "<small>" + x + "</small>").join("") +
        "</div></div>"
      );
    },
    11,
  );
  add(
    "dated",
    "Запись с датой",
    (date = "14 июня", value = "72,4 кг") =>
      '<button class="jr-dated"><span>' +
      date +
      "</span><b>" +
      value +
      "</b>" +
      art.ChevronRight +
      "</button>",
  );
  add(
    "actions",
    "Действия",
    (content = h("action.workouts")) =>
      '<div class="jr-actions">' + content + "</div>",
  );
  add(
    "record",
    "Карточка фильма",
    (name = "Шарада", detail = "1963 · 1 / 2", text = "Комедия") =>
      '<div class="jr-record"><img alt="" src="' +
      DS.poster(name) +
      '"><div><h2>' +
      name +
      "</h2><p>" +
      detail +
      "</p><p>" +
      text +
      "</p></div></div>",
  );
  add(
    "loading",
    "Загрузка раздела",
    () =>
      '<div class="jr-lines ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(4) +
      "</div>",
  );
  add(
    "loading.month",
    "Загрузка календаря",
    () =>
      '<div class="jr-wait ds-skeleton" aria-busy="true"><p></p><section>' +
      "<i></i>".repeat(35) +
      "</section></div>",
  );
  add(
    "loading.chart",
    "Загрузка графика",
    () =>
      '<div class="jr-wait ds-skeleton" aria-busy="true"><p></p><h2></h2><p></p><section class="chart"></section><p></p><p></p></div>',
  );
  add(
    "progress",
    "Порог зачёта",
    (count = 6, en = false, total = 10, finished = false) =>
      '<div class="jr-progress"><b>' +
      count +
      " / " +
      total +
      '</b><div><i style="width:' +
      (count / total) * 100 +
      '%"></i></div><span>' +
      (finished
        ? count >= total * 0.7
          ? en
            ? "Counted"
            : "Зачтено"
          : en
            ? "Not counted"
            : "Не зачтено"
        : count >= total * 0.7
          ? en
            ? "Enough to count"
            : "Уже достаточно для зачёта"
          : en
            ? Math.ceil(total * 0.7) + " sets to count"
            : "Для зачёта нужно " +
              Math.ceil(total * 0.7) +
              (Math.ceil(total * 0.7) < 5 ? " подхода" : " подходов")) +
      "</span></div>",
  );
  add(
    "clock",
    "Таймер на весь экран",
    (time = "01:12", label = "Отдых", pct = 60) =>
      '<div class="jr-clock" style="--elapsed:' +
      pct +
      '%"><div><b>' +
      time +
      "</b>" +
      label +
      "</div></div>",
  );
  add(
    "timerBar",
    "Таймер · полоса внизу",
    (
      time = "01:12",
      label = "Отдых",
      to = "TRAIN.timer",
      words = ["Пауза", "Развернуть"],
      pct = 20,
    ) =>
      '<div class="jr-timer" style="--elapsed:' +
      pct +
      '%"><div><button data-jump="' +
      to +
      '" aria-label="' +
      words[1] +
      '"><b>' +
      time +
      "</b><span>" +
      label +
      "</span></button><button>+30</button>" +
      DS.button("pause", art.Pause, "icon", words[0]) +
      DS.button("expand", art.ChevronUp, "icon", words[1]).replace(
        "<button",
        '<button data-jump="' + to + '"',
      ) +
      "</div></div>",
  );
  add(
    "editRow",
    "Строка редактора",
    (
      name = "День A",
      detail = "2 варианта",
      to = "",
      place = "middle",
      words = ["Выше", "Ниже", "Перетащить"],
    ) =>
      '<div class="jr-edit' +
      (place === "drag" ? " drag" : "") +
      '"><span role="img" aria-label="' +
      words[2] +
      '">' +
      art.GripVertical +
      "</span><button" +
      (to ? ' data-jump="' + to + '"' : "") +
      "><b>" +
      name +
      "<small>" +
      detail +
      "</small></b></button>" +
      ["ChevronUp", "ChevronDown"]
        .map((key, i) =>
          DS.button("edit" + key, art[key], "icon", words[i] + " · " + name).replace(
            "<button",
            place === ["first", "last"][i] || place === "only"
              ? "<button disabled"
              : "<button",
          ),
        )
        .join("") +
      "</div>",
  );
  add(
    "member",
    "Участник списка",
    (
      name = "Лена",
      detail = "@lena_k",
      image = 4,
      role = "",
      to = "",
      more = "Действия",
    ) =>
      '<div class="jr-member"><img alt="" src="../../../web/public/avatars/avatar_0' +
      image +
      '.svg"><b>' +
      name +
      "<small>" +
      detail +
      "</small></b>" +
      (role ? "<span>" + role + "</span>" : "") +
      (to
        ? DS.button("more", art.Ellipsis, "icon", more + " · " + name).replace(
            "<button",
            '<button data-jump="' + to + '"',
          )
        : "") +
      "</div>",
  );
  // A person to invite: the owner either invites them or waits and may take it back.
  const person = (name, detail, image, right) =>
    view("member", name, detail, image).replace(/<\/div>$/, right + "</div>");
  add(
    "memberInvite",
    "Кого пригласить",
    (name = "Лена", detail = "@lena_k", image = 4, action = "Пригласить") =>
      person(name, detail, image, DS.button("invite" + image, action, "soft")),
  );
  add(
    "memberWaiting",
    "Ждёт ответа",
    (
      name = "Лена",
      detail = "@lena_k",
      image = 4,
      status = "Ждёт ответа",
      revoke = "Отозвать",
    ) =>
      person(
        name,
        detail,
        image,
        "<span>" +
          status +
          "</span>" +
          DS.button("revoke" + image, art.X, "icon", revoke + " · " + name),
      ),
  );
  // A person who asks to be friends, and a friend. Both rows end with a cross: decline or
  // remove. Removing a friend asks first.
  add(
    "memberAsks",
    "Запрос в друзья",
    (
      name = "Лев Орлов",
      detail = "@lev_o",
      image = 7,
      accept = "Принять",
      decline = "Отклонить",
      to = "",
      no = "",
    ) =>
      person(
        name,
        detail,
        image,
        DS.button("accept" + image, accept, "primary", accept + " · " + name).replace(
          "<button",
          to ? '<button data-preview="' + to + '"' : "<button",
        ) +
          DS.button("decline" + image, art.X, "icon", decline + " · " + name).replace(
            "<button",
            no ? '<button data-preview="' + no + '"' : "<button",
          ),
      ),
  );
  // The same request on Today: no title above it, so it says what it is and names both
  // answers.
  add(
    "friendAsks",
    "Запрос в друзья на «Сегодня»",
    (
      name = "Лев Орлов",
      detail = "Хочет дружить",
      image = 7,
      accept = "Принять",
      decline = "Отклонить",
      to = "",
      no = "",
    ) => {
      const answer = (key, label, kind, target) =>
        DS.button(key + image, label, kind, label + " · " + name).replace(
          "<button",
          target ? '<button data-preview="' + target + '"' : "<button",
        );
      return (
        '<div class="jr-panel jr-asks">' +
        person(name, detail, image, "") +
        "<div>" +
        answer("accept", accept, "primary", to) +
        answer("decline", decline, "soft", no) +
        "</div></div>"
      );
    },
  );
  add(
    "memberFriend",
    "Друг",
    (
      name = "Лена Ким",
      detail = "@lena_k",
      image = 4,
      remove = "Убрать из друзей",
      to = "",
    ) =>
      person(
        name,
        detail,
        image,
        DS.button("remove" + image, art.X, "icon", remove + " · " + name).replace(
          "<button",
          to ? '<button data-preview="' + to + '"' : "<button",
        ),
      ),
  );
  add(
    "editor",
    "Редактор программы",
    (general = view("row"), days = view("row")) =>
      '<div class="jr-editor">' +
      view("panel", general) +
      view("panel", days) +
      "</div>",
  );
  add(
    "split",
    "Две колонки на компьютере",
    (main = view("panel"), side = view("panel")) =>
      '<div class="jr-split"><div>' + main + "</div><div>" + side + "</div></div>",
  );
  add(
    "calendar",
    "Месяц",
    // June 2027 starts on a Tuesday. A range is a pair of days for a bulk mark.
    (days = "Пн Вт Ср Чт Пт Сб Вс", selected = 14, range = []) =>
      '<div class="jr-month">' +
      days
        .split(" ")
        .map((x) => "<small>" + x + "</small>")
        .join("") +
      Array.from({ length: 30 }, (_, i) => {
        const day = i + 1,
          picked = range.length && day >= range[0] && day <= range[1];
        const kind =
          { 4: "part", 8: "cant", 10: "cant", 13: "miss", 14: "" }[day] ??
          (day < 14 ? "done" : "plan");
        return (
          '<button data-day="' +
          day +
          '" data-jump="CAL.day" aria-pressed="' +
          (picked || (!range.length && day === selected)) +
          '" class="' +
          kind +
          (day === 14 ? " today" : "") +
          '">' +
          day +
          "</button>"
        );
      }).join("") +
      "</div>",
  );
  add(
    "legend",
    "Обозначения календаря",
    (
      done = "Зачтено",
      part = "Не до конца",
      miss = "Пропуск",
      cant = "Не могу",
      plan = "По плану",
    ) =>
      '<div class="jr-legend">' +
      Object.entries({ done, part, miss, cant, plan })
        .map(([kind, name]) => '<span class="' + kind + '">' + name + "</span>")
        .join("") +
      "</div>",
  );
  add(
    "bars",
    "Занятия по дням и месяцам",
    (
      values = [1, 0, 2, 1, 0, 1, 2],
      labels = ["1", "7"],
      top = "2",
      name = "Занятия",
    ) => {
      const max = Math.max(...values);
      return (
        '<div class="jr-bars" role="img" aria-label="' +
        name +
        '"><b>' +
        top +
        "</b><div>" +
        values
          .map((n) => '<i style="height:' + (n / max) * 100 + '%"></i>')
          .join("") +
        "</div><p>" +
        labels.map((x) => "<small>" + x + "</small>").join("") +
        "</p></div>"
      );
    },
    11,
  );
  add(
    "layout",
    "Содержимое раздела",
    (
      body = view("panel"),
      rail = "",
      bar = DS.bar({ tone: "health" }),
      tone = "health",
      after = "",
    ) =>
      '<div class="jr-layout ' +
      tone +
      '">' +
      rail +
      '<div class="jr-main">' +
      bar +
      '<div class="jr-content">' +
      body +
      "</div>" +
      after +
      "</div></div>",
  );
})();
library["journey.palette"] = [
  3,
  "Цвет метки",
  () =>
    '<div data-ds="journey.palette" class="jr-choices">' +
    [
      "gray",
      "red",
      "orange",
      "yellow",
      "green",
      "teal",
      "blue",
      "purple",
      "pink",
    ]
      .map(
        (color, i) =>
          '<button class="ds-chip" aria-label="' +
          color +
          '" aria-pressed="' +
          (i === 1) +
          '" style="--strong:var(--on-label-' +
          color +
          '-container);background:var(--label-' +
          color +
          "-container);color:var(--on-label-" +
          color +
          '-container)">' +
          (i === 1 ? art.Check : "") +
          "</button>",
      )
      .join("") +
    "</div>",
];
