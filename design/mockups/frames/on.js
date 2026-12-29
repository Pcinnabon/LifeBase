const q = new URLSearchParams(location.search),
  pick = q.has("pick"),
  // A state keeps its number when another one leaves the list.
  s = Number(tabs[Number(q.get("state")) || 0][3].slice(1)),
  main = document.querySelector("main");
const account = q.get("account") === "second" ? "second" : "demo",
  key = "lifebase.9.12." + account;
const standard = account === "demo" ? "alex_42" : "sam_24";
let d = {
  step: s === 9 || s === 10 ? 1 : s >= 11 && s <= 15 ? 2 : 0,
  name: s === 3 ? "" : account === "demo" ? "Alex" : "Sam",
  nick:
    {
      3: "",
      4: "a!",
      5: "alex_17",
      6: "alex_demo",
      7: "alex_17",
      8: "alex_17",
      10: "alex_17",
      16: "alex_demo",
    }[s] ?? standard,
  lang: q.get("lang") === "en" ? "en" : "ru",
  mode: "system",
  selected: s >= 12 && s <= 14 ? [0, 1] : [],
};
let status = { 5: "checking", 8: "network", 16: "conflict" }[s],
  save = { 13: "busy", 14: "failed", 15: "offline", 17: "done" }[s],
  resume = s === 10,
  timer;
if (!pick && (!s || q.has("resume"))) {
  const draft = JSON.parse(localStorage.getItem(key) || "null");
  if (draft) {
    d = draft;
    resume = true;
    status = save = null;
  }
}
const r = (a, b) => (d.lang === "ru" ? a : b);
const remember = () => {
  if (!pick) {
    localStorage.setItem(key, JSON.stringify(d));
    history.replaceState(
      null,
      "",
      "?state=0&account=" +
        account +
        "&theme=" +
        (q.get("theme") === "dark" ? "dark" : "light"),
    );
  }
};
const { button, field, option } = DS;
const get = (id) => document.getElementById(id);
function check() {
  const nick = d.nick.trim().toLowerCase();
  return !/^[a-z0-9_]{3,30}$/.test(nick)
    ? "invalid"
    : nick === standard
      ? "current"
      : ["admin", "support", "alex_demo"].includes(nick)
        ? "taken"
        : "free";
}
function validate() {
  const st = status || check(),
    invalid = ["invalid", "taken", "conflict"].includes(st);
  get("nick").setAttribute("aria-invalid", invalid);
  get("result").className =
    invalid || st === "network" ? "bad" : st === "free" ? "good" : "";
  get("result").textContent = {
    invalid: r(
      "3–30 латинских букв, цифр или знаков подчёркивания.",
      "Use 3–30 letters A–Z, numbers or underscores.",
    ),
    current: r(
      "По никнейму вас узнают другие участники. Изменить его можно в профиле.",
      "Others can identify you by your username. You can change it in your profile.",
    ),
    checking: r("Проверяем…", "Checking…"),
    taken: r(
      "Этот никнейм занят. Попробуйте другой.",
      "This username is taken. Try another.",
    ),
    free: r("Этот никнейм свободен.", "This username is available."),
    conflict: r(
      "Пока вы настраивали профиль, никнейм заняли. Выберите другой. Остальные ответы сохранены в черновике.",
      "Someone just took this username. Choose another. Your other choices are still in the draft.",
    ),
    network: r(
      "Нет сети. Не удалось проверить никнейм.",
      "Offline. Could not check your username.",
    ),
  }[st];
  get("next").innerHTML =
    st === "network"
      ? r("Обновить", "Refresh")
      : r("Далее", "Next") + art.ArrowRight;
  get("next").disabled = !["current", "free", "network"].includes(st);
}
function verify() {
  clearTimeout(timer);
  status = check() === "invalid" || check() === "current" ? null : "checking";
  validate();
  if (status)
    timer = setTimeout(() => {
      status = navigator.onLine ? null : "network";
      validate();
    }, 350);
}
function render() {
  clearTimeout(timer);
  const theme =
    d.mode === "system"
      ? q.get("theme") === "dark"
        ? "dark"
        : "light"
      : d.mode;
  document.documentElement.className = theme;
  document.documentElement.lang = d.lang;
  const step = d.step,
    busy = save === "busy";
  const head =
    "<header>" +
    DS.brand() +
    button("exit", art.LogOut, "icon", r("Выйти", "Sign out")) +
    "</header>";
  if (save === "done") {
    main.innerHTML =
      '<section class="ready"><article>' +
      '<figure data-ds="illustration">' +
      drawScene("Ready") +
      "</figure><h1>" +
      r("Профиль настроен", "Profile ready") +
      "</h1><p>" +
      r(
        "Настройки можно изменить в профиле.",
        "You can change your settings in your profile.",
      ) +
      "</p>" +
      DS.link(
        "../today.html#" +
          (d.selected.length || s === 17 ? "H1.first" : "H1.empty"),
        r("Сегодня", "Today"),
      ) +
      "</article></section>";
    return;
  }
  const titles = [
    r("Добро пожаловать в LifeBase", "Welcome to LifeBase"),
    r("Язык и тема", "Language and theme"),
    r("Разделы", "Sections"),
  ];
  const modes = ["system", "light", "dark"];
  const body =
    step === 0
      ? "<div>" +
        field("name", r("Имя", "Name"), 100) +
        '<p id="nameHint">' +
        r(
          "Это имя видят участники ваших общих списков.",
          "Members of your shared watchlists see this name.",
        ) +
        "</p></div>" +
        "<div>" +
        field("nick", r("Никнейм", "Username"), 30) +
        '<div id="nickHint"><p id="result" role="status"></p></div></div>'
      : step === 1
        ? "<div>" +
          r("Язык", "Language") +
          '<div class="group">' +
          ["ru", "en"]
            .map((l, i) =>
              option(
                l,
                i ? "English" : "Русский",
                d.lang === l,
              ),
            )
            .join("") +
          "</div></div><div>" +
          r("Тема", "Theme") +
          '<div class="group choices">' +
          modes
            .map((m, i) =>
              option(
                m,
                [art.Monitor, art.Sun, art.Moon][i] +
                  r(
                    ["Системная", "Светлая", "Тёмная"],
                    ["System", "Light", "Dark"],
                  )[i],
                m === d.mode,
              ),
            )
            .join("") +
          "</div></div>"
        : "<p>" +
          r(
            "Выберите, чем хотите пользоваться. Можно ничего не выбирать.",
            "Choose what you want to use. You can leave them all off.",
          ) +
          "</p><div>" +
          ["watchlist", "workouts", "health", "expenses", "storage", "personal"]
            .map((k, i) => {
              const on = d.selected.includes(i);
              return DS.card(
                "card" + i,
                k,
                [art.Clapperboard, art.Dumbbell, art.Activity, art.Wallet, art.Refrigerator, art.ListTodo][i],
                r(
                  ["Киносписки", "Тренировки", "Здоровье", "Траты", "Дом и кухня", "Личные дела"],
                  ["Watchlists", "Workouts", "Health", "Expenses", "Home and kitchen", "Errands"],
                )[i],
                r(
                  [
                    "Фильмы и сериалы для себя и друзей",
                    "Занятия, расписание и прогресс",
                    "Вес, цель и история",
                    "Выписки, чеки и на что уходят деньги",
                    "Запасы, покупки, меню и рецепты",
                    "Дела, метки, повторы и поручения друзьям",
                  ],
                  [
                    "Movies and shows for you and friends",
                    "Sessions, schedule and progress",
                    "Weight, goal and history",
                    "Statements, receipts and where the money goes",
                    "Food at home, shopping, menu and recipes",
                    "To-dos, labels, repeats and errands for friends",
                  ],
                )[i],
                on,
                busy,
              );
            })
            .join("") +
          "</div><p>" +
          r(
            "Позже это можно изменить в «Разделах».",
            "You can change this later in Sections.",
          ) +
          "</p>" +
          (save && !busy
            ? '<p role="alert" class="bad">' +
              (save === "offline"
                ? r(
                    "Нет сети. Черновик на устройстве. Повторите после подключения.",
                    "Offline. Your draft is on this device. Retry when connected.",
                  )
                : r(
                    "Не удалось сохранить профиль. Повторите попытку.",
                    "Could not save your profile. Try again.",
                  )) +
              "</p>"
            : "");
  main.innerHTML =
    head +
    "<section><p>" +
    r("Шаг " + (step + 1) + " из 3", "Step " + (step + 1) + " of 3") +
    (resume
      ? r(" · продолжаем с места остановки", " · picking up where you left off")
      : "") +
    "</p>" +
    DS.progress(step) +
    '<article><h1 tabindex="-1">' +
    titles[step] +
    "</h1>" +
    body +
    "</article><footer>" +
    (step ? button("back", art.ArrowLeft) : "") +
    button(
      "next",
      busy
        ? r("Сохраняем…", "Saving…")
        : save
          ? r("Повторить", "Retry")
          : (step === 2 ? r("Готово", "Finish") : r("Далее", "Next")) +
            art.ArrowRight,
      "primary",
    ) +
    "</footer></section>" +
    DS.dialog(
      r("Выйти из аккаунта?", "Sign out?"),
      r(
        "Черновик настройки на этом устройстве будет удалён.",
        "Your setup draft will be removed from this device.",
      ),
      button("cancel", r("Остаться", "Stay"), "primary"),
      button("logout", r("Выйти", "Sign out"), "ghost", "", "bad"),
    );
  if (step) get("back").ariaLabel = r("Назад", "Back");
  if (!step) {
    get("name").value = d.name;
    get("nick").value = d.nick;
    validate();
  }
  if (s === 18 && !main.dataset.closed)
    main.querySelector("dialog").showModal();
  if (busy) {
    get("next").setAttribute("aria-busy", "true");
    main.querySelectorAll("button").forEach((b) => (b.disabled = true));
  }
  if (busy || status === "checking")
    document.documentElement.dataset.autoStep = "onboarding";
  if (pick && !q.has("preview")) return;
  if (pick && status === "checking") verify();
  if (pick && !busy) return;
  if (busy) {
    setTimeout(() => {
      if (!pick) localStorage.removeItem(key);
      save = "done";
      render();
    }, 900);
    return;
  }
  function update(id) {
    resume = false;
    remember();
    render();
    if (id) get(id).focus();
    else {
      scrollTo(0, 0);
      main.querySelector("h1").focus({ preventScroll: true });
    }
  }
  if (!resume && s !== 0) remember();
  get("exit").onclick = () => main.querySelector("dialog").showModal();
  get("cancel").onclick = () => {
    main.dataset.closed = 1;
    main.querySelector("dialog").close();
  };
  main.querySelector("dialog").oncancel = () => (main.dataset.closed = 1);
  get("logout").onclick = () => {
    localStorage.removeItem(key);
    location.href = "auth.html?state=0&lang=" + d.lang + "&theme=" + theme;
  };
  if (step)
    get("back").onclick = () => {
      d.step--;
      save = null;
      update();
    };
  get("next").onclick = () => {
    if (!step && status === "network") {
      verify();
      return;
    }
    if (step === 2) save = "busy";
    else {
      if (!step) {
        d.name = d.name.trim() || (account === "demo" ? "Alex" : "Sam");
        d.nick = d.nick.trim().toLowerCase();
      }
      d.step++;
    }
    update();
  };
  if (step === 0) {
    get("name").oninput = (e) => {
      d.name = e.target.value;
      remember();
    };
    get("nick").oninput = (e) => {
      d.nick = e.target.value;
      remember();
      verify();
    };

    if (status === "checking") verify();
  } else if (step === 1) {
    for (const id of [...modes, "ru", "en"])
      get(id).onclick = () => {
        d[modes.includes(id) ? "mode" : "lang"] = id;
        update(id);
      };
  } else
    for (const i of [0, 1, 2]) {
      const el = get("card" + i);
      el.onclick = () => {
        d.selected = d.selected.includes(i)
          ? d.selected.filter((n) => n !== i)
          : [...d.selected, i];
        update(el.id);
      };
      el.onkeydown = (e) => {
        if ([" ", "Enter"].includes(e.key)) {
          e.preventDefault();
          el.click();
        }
      };
    }
}
render();
if (pick) {
  const script = document.createElement("script");
  script.src = "../select.js";
  document.body.append(script);
}
