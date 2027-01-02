// The look chosen in step 11.2: one top bar, dialogs that rise from the bottom of a phone,
// and working screens with large type instead of a drawing. Loaded after the other libraries.
(() => {
  const icon = (paths) =>
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths +
    "</svg>";
  Object.assign(art, {
    Search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
    Filters: icon(
      '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    ),
    Bookmark: icon('<path d="M6 3h12v18l-6-4.5L6 21z"/>'),
    Pause: icon('<path d="M8 5v14M16 5v14"/>'),
    Trash: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>'),
    Offline: icon(
      '<path d="m3 3 18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7m4.5.2A10 10 0 0 1 19 13M2 9a15 15 0 0 1 4.3-2.7M10 5.1A15 15 0 0 1 22 9M12 20h.01"/>',
    ),
    External: icon('<path d="M7 17 17 7M9 7h8v8"/>'),
    // A frame with a play mark: the film strip was too dense beside the other icons.
    Film: icon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/>'),
    Undo: icon('<path d="M9 7H4V2M4 7a9 9 0 1 1-1 8"/>'),
    Spark: icon('<path d="M11 3 13 9l6 2-6 2-2 6-2-6-6-2 6-2zM19 3v4m-2-2h4M19 17v4m-2-2h4"/>'),
    Copy: icon('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>'),
    Paste: icon('<path d="M9 4H5v17h14V4h-4M9 2h6v4H9zM9 12h6m-6 4h4"/>'),
    Repeat: icon('<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>'),
    Document: icon('<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7m-7 4h5"/>'),
    Download: icon('<path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>'),
    // The buttons of browsers and phones that the installation guide points to.
    Share: icon('<path d="M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3"/>'),
    HomeAdd: icon('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8m-4-4h8"/>'),
    Dots: icon('<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>'),
    InstallHere: icon('<path d="M12 3v9m-3.5-3.5L12 12l3.5-3.5M8 5H3v12h18V5h-5M8 21h8"/>'),
    InstallPhone: icon('<path d="M12 3H6v18h11v-6M17 3v8m-3.5-3.5L17 11l3.5-3.5"/>'),
  });
  const add = (key, title, render, sheet = 6) =>
    (library[key] = [
      sheet,
      title,
      (...args) =>
        render(...args).replace(/^<(\w+)/, '<$1 data-ds="' + key + '"'),
    ]);
  const go = (html, to) =>
    to ? html.replace("<button", '<button data-jump="' + to + '"') : html;
  const barIcon = (id, glyph, label, to) =>
    go(DS.button("bar-" + id, art[glyph], "icon", label), to);
  add(
    "bar.avatar",
    "Аватар в панели",
    (label = "Профиль", to = "") =>
      go(
        '<button class="app-me" aria-label="' +
          label +
          '"><img alt="" src="../../../web/public/avatars/avatar_03.svg"></button>',
        to,
      ),
  );
  // Five numbers of an hour and of a minute: the middle one is chosen.
  const wheel = (middle, count) =>
    "<span>" +
    [-2, -1, 0, 1, 2]
      .map((step) => +middle + step)
      .map((n) => (n < 0 || n >= count ? "<i></i>" : (n === +middle ? "<b>" : "<i>") + String(n).padStart(2, "0") + (n === +middle ? "</b>" : "</i>")))
      .join("") +
    "</span>";
  add(
    "time.wheels",
    "Колёсики времени",
    (time = "10:12") => '<div class="app-wheels">' + wheel(time.split(":")[0], 24) + "<em>:</em>" + wheel(time.split(":")[1], 60) + "</div>",
  );
  add(
    "bar.tabs",
    "Вкладки раздела",
    (tabs = [["Сегодня"], ["Программы"]], on = 0, pinned = "") =>
      '<nav class="app-tabs">' +
      tabs
        .map(([name, to, count], i) =>
          go(
            '<button aria-current="' +
              (i === on ? "page" : "false") +
              '">' +
              name +
              (count === undefined ? "" : "<i>" + count + "</i>") +
              "</button>",
            to,
          ),
        )
        .join("") +
      pinned +
      "</nav>",
  );
  // A section of two parts: the switch stands in the place of the title.
  add(
    "bar.parts",
    "Две части раздела",
    (parts = [["Склад"], ["Кухня"]], on = 0) =>
      '<nav class="app-parts">' +
      parts
        .map(([name, to], i) =>
          go('<button aria-current="' + (i === on ? "page" : "false") + '">' + name + "</button>", to),
        )
        .join("") +
      "</nav>",
  );
  // Stays at the right edge while the tabs scroll under it. The number counts the filters.
  add(
    "bar.filter",
    "Фильтры в строке вкладок",
    (label = "Фильтры", to = "", chosen = 1) =>
      go(
        '<button class="app-pin" aria-label="' +
          label +
          (chosen ? ": " + chosen : "") +
          '">' +
          art.Filters +
          (chosen ? "<b>" + chosen + "</b>" : "") +
          "</button>",
        to,
      ),
  );
  add(
    "bar.search",
    "Поиск в панели",
    (label = "Поиск в списке", value = "", to = "") =>
      '<label class="app-search"' +
      (to ? ' data-jump="' + to + '"' : "") +
      ">" +
      art.Search +
      '<input type="search" aria-label="' +
      label +
      '" placeholder="' +
      label +
      '" value="' +
      value +
      '" readonly></label>',
  );
  add(
    "bar.action",
    "Действие в панели",
    (glyph = "Plus", label = "Добавить", to = "", main = true) =>
      go(
        '<button class="app-do' +
          (main ? " main" : "") +
          '">' +
          art[glyph] +
          label +
          "</button>",
        to,
      ),
  );
  // A check mark that appears in the bar once something on the page has changed.
  const saveButton = (label, attributes) =>
    '<button class="app-save" aria-label="' +
    label +
    '"' +
    attributes +
    ">" +
    art.Check +
    "</button>";
  add(
    "save.ready",
    "Сохранить в панели",
    (label = "Сохранить", to = "", fresh = false) =>
      go(saveButton(label, fresh ? ' data-fresh=""' : ""), to),
  );
  add("save.off", "Сохранить в панели · есть ошибка", (label = "Сохранить") =>
    saveButton(label, " disabled"),
  );
  // A spinner covers the icon, so the bar keeps its layout.
  add(
    "save.busy",
    "Сохранить в панели · сохраняем",
    (status = "Сохраняем…") => saveButton(status, ' disabled aria-busy="true"'),
  );
  add(
    "fab",
    "Добавить на телефоне",
    (label = "Добавить", to = "") =>
      go('<button class="app-fab">' + art.Plus + label + "</button>", to),
  );
  for (const [tone, name] of [
    ["workouts", "Тренировки"],
    ["watchlist", "Киносписки"],
    ["health", "Здоровье"],
    ["expenses", "Траты"],
    ["storage", "Дом и кухня"],
    ["personal", "Личные дела"],
    ["brand", "План дня"],
    ["plain", "Сегодня"],
  ])
    add(
      "bar." + tone,
      "Верхняя панель · " + name,
      ({
        title = name,
        sub = "",
        back = "",
        close = "",
        me = tone === "plain" && !close,
        tools = "",
        tabs,
        on,
        pinned = "",
        offline = "",
        large = false,
        parts,
        part = 0,
        words = ["Назад", "Закрыть", "Профиль"],
      } = {}) =>
        '<header class="app-bar ' +
        tone +
        (back ? " nested" : "") +
        (large ? " large" : "") +
        (parts ? " parted" : "") +
        '"><div>' +
        (back ? barIcon("back", "ArrowLeft", words[0], back) : "") +
        (parts ? DS.home("bar.parts", parts, part) : "") +
        "<hgroup><h1>" +
        title +
        "</h1>" +
        (sub ? "<small>" + sub + "</small>" : "") +
        "</hgroup>" +
        tools +
        // One way out: a page with Back has no Close.
        (me
          ? DS.home("bar.avatar", words[2], me === true ? "" : me)
          : close && !back
            ? barIcon("close", "X", words[1], close)
            : "") +
        "</div>" +
        (large
          ? '<div class="app-big" aria-hidden="true"><b>' +
            title +
            "</b><small>" +
            sub +
            "</small></div>"
          : "") +
        (tabs ? DS.home("bar.tabs", tabs, on, pinned) : "") +
        offline +
        "</header>",
    );
  DS.bar = ({ tone = "plain", ...options }) =>
    DS.home("bar." + (library["bar." + tone] ? tone : "plain"), options);
  // On a phone a long name stands on its own line under the buttons. As the page scrolls,
  // that line folds away and the name appears between the buttons.
  add("bar.large", "Верхняя панель · название на своей строке", () =>
    library["bar.watchlist"][2]({
      title: "Кино по пятницам",
      sub: "3 участника",
      back: "W1",
      large: true,
    }),
  );
  DS.foldBar = (bar) => {
    const big = bar?.querySelector(".app-big");
    if (!big?.offsetHeight) return;
    const full = big.offsetHeight,
      // The row of buttons grows by 16 px meanwhile.
      way = full - 16;
    const fold = () => {
      const part = Math.min(1, Math.max(0, scrollY / way));
      bar.style.setProperty("--fold", part);
      big.style.height = full * (1 - part) + "px";
      // The page keeps its height, so the content follows the finger.
      bar.style.marginBottom = way * part + "px";
    };
    let touching = false,
      timer;
    // Never rests halfway: it opens or folds to the nearer end.
    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!touching && scrollY > 0 && scrollY < way)
          scrollTo({
            top: scrollY < way / 2 ? 0 : way,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
          });
      }, 120);
    };
    addEventListener("scroll", () => (fold(), settle()), { passive: true });
    addEventListener("touchstart", () => (touching = true), { passive: true });
    addEventListener("touchend", () => ((touching = false), settle()));
    fold();
    return way;
  };
  DS.barIcon = barIcon;
  add(
    "sheet",
    "Шторка и диалог с формой",
    // On a phone the handle shows that the sheet closes with a swipe down. On a computer
    // a sheet without a button that leaves it has a cross, named by `close`. A card may
    // have one more sign beside the cross: [icon, name, target].
    (
      title = "Новая метка",
      content = DS.field("sheetName", "Название", 60),
      close = "",
      tool,
    ) =>
      '<dialog class="app-sheet" aria-labelledby="question"' +
      (location.pathname.endsWith("components.html") ? " open" : "") +
      '><i class="app-handle"></i><h1 id="question" tabindex="-1">' +
      title +
      "</h1>" +
      content +
      (tool ? DS.button("sheetTool", art[tool[0]], "icon", tool[1]).replace("<button", '<button data-jump="' + tool[2] + '"') : "") +
      (close ? DS.button("closeSheet", art.X, "icon", close) : "") +
      "</dialog>",
    4,
  );
  add(
    "lead",
    "Главное на рабочем экране",
    (value = "Силовая", caption = "Сегодня · 14 июня", detail = "День A") =>
      '<section class="app-lead">' +
      (caption ? "<b>" + caption + "</b>" : "") +
      "<h2>" +
      value +
      "</h2>" +
      (detail ? "<p>" + detail + "</p>" : "") +
      "</section>",
  );
  add(
    "moment",
    "Особый момент с рисунком",
    (
      value = "Засчитано",
      caption = "",
      detail = "7 из 10 подходов",
      image = "Trophy",
    ) =>
      '<section class="app-moment">' +
      drawScene(image) +
      (caption ? "<b>" + caption + "</b>" : "") +
      "<h2>" +
      value +
      "</h2><p>" +
      detail +
      "</p></section>",
    7,
  );
  // Lives in the top bar and takes its colour.
  add(
    "offline",
    "Нет сети",
    (
      title = "Нет сети",
      detail = "Подключитесь, чтобы внести изменения",
      action = "Обновить",
    ) =>
      '<aside class="app-offline" role="status">' +
      art.Offline +
      "<span><b>" +
      title +
      "</b><small>" +
      detail +
      "</small></span>" +
      (action ? "<button>" + action + "</button>" : "") +
      "</aside>",
    8,
  );
  // Something is gone for good. It stands in the bar like "offline" and is closed by hand.
  add(
    "lost",
    "Доступ потерян",
    (
      title = "Список недоступен",
      detail = "Его удалили или закрыли вам доступ",
      close = "Закрыть",
      to = "",
    ) =>
      '<aside class="app-offline" role="status">' +
      art.CircleAlert +
      "<span><b>" +
      title +
      "</b><small>" +
      detail +
      "</small></span>" +
      barIcon("gone", "X", close, to) +
      "</aside>",
    8,
  );
  add(
    "banner",
    "Закрываемая полоса",
    (text = "Вышла новая версия", action = "Обновить", close = "Закрыть") =>
      '<aside class="app-banner" role="status"><span>' +
      text +
      "</span><button>" +
      action +
      "</button>" +
      barIcon("dismiss", "X", close) +
      "</aside>",
    8,
  );
})();
