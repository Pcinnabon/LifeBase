(() => {
  const add = (key, title, fn) =>
    (library["cinema." + key] = [
      6,
      title,
      (...args) =>
        fn(...args).replace(/^<(\w+)/, '<$1 data-ds="cinema.' + key + '"'),
    ]);

  add(
    "quick",
    "Быстрая оценка",
    (text = "Оценить") =>
      '<button class="cin-quick" data-jump="TITLE.rate">' + text + "</button>",
  );
  add(
    "heading",
    "Шапка киносписка",
    (title = "Кино по пятницам", sub = "3 участника", actions = "") =>
      `<div class="cin-head"><div><h1>${title}</h1><small>${sub}</small></div>${actions}</div>`,
  );
  add(
    "list",
    "Киносписок",
    (
      name = "Кино по пятницам",
      members = "3 участника",
      counts = ["Хотим", "Смотрим", "Пауза", "Посмотрели"],
      nums = [2, 1, 1, 3],
      n = 3,
    ) =>
      `<button class="cin-list"><span class="cin-faces">${Array.from({ length: n }, (_, i) => '<img alt="" src="../../../web/public/avatars/avatar_0' + (3 + i) + '.svg">').join("")}</span><b>${name}</b><small>${members}</small><span class="cin-counts">${counts.map((c, i) => "<span><b>" + nums[i] + "</b>" + c + "</span>").join("")}</span></button>`,
  );
  for (const active of [false, true]) {
    add(
      active ? "active" : "chip",
      active ? "Выбранный фильтр" : "Фильтр",
      (label = "Комедия") =>
        `<button class="cin-chip" aria-pressed="${active}">${label}</button>`,
    );
  }
  add(
    "message",
    "Подсказка и восстановление",
    (
      title = "Добавьте фильм",
      detail = "Выберите фильм в списке или добавьте новый.",
      action = "",
      image = "MovieNight",
    ) =>
      `<div class="cin-message">${drawHomeArt(image)}<h2>${title}</h2><p>${detail}</p>${action}</div>`,
  );
  add(
    "block",
    "Группа параметров",
    (title = "Жанры", content = "Комедия") =>
      `<section class="cin-block"><b>${title}</b><div>${content}</div></section>`,
  );
  add(
    "loading",
    "Загрузка фильмов",
    () =>
      '<div class="ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b></div>".repeat(5) +
      "</div>",
  );
  add(
    "loadingLists",
    "Загрузка списков",
    () =>
      '<div class="movie-cards ds-skeleton" aria-busy="true">' +
      "<div><i></i><b></b><b></b></div>".repeat(3) +
      "</div>",
  );
  add(
    "search",
    "Поиск и фильтры",
    (
      label = "Поиск в списке",
      filters = "Фильтры",
      value = "",
      active = false,
    ) =>
      `<div class="cin-search"><input data-jump="W2.search" type="search" aria-label="${label}" placeholder="${label}" value="${value}" readonly><a href="../movies.html#WL.filters" data-jump="WL.filters" class="cin-filter" aria-pressed="${active}">${filters}</a></div>`,
  );
})();

// Reuse the reviewed source sheets. Only import inert markup, never their scripts.
const sourceBoards = new Map();
function sourceBoard(name) {
  if (!sourceBoards.has(name))
    sourceBoards.set(
      name,
      fetch(name + ".html").then(async (response) => {
        if (!response.ok) throw Error(name);
        const doc = new DOMParser().parseFromString(
          await response.text(),
          "text/html",
        );
        const root = doc.querySelector("body > div");
        // Numbered annotations belong to the original review, not the interface.
        root
          .querySelectorAll('span[style*="pointer-events: none"]')
          .forEach((el) => {
            if (/^\d+$/.test(el.textContent)) el.remove();
          });
        root.classList.add("cin-source");
        root
          .querySelectorAll("header,nav,a,div,span,img,aside,button")
          .forEach((el) => el.classList.add("cin-original"));
        root.dataset.source = name;
        return root;
      }),
    );
  return sourceBoards.get(name);
}
const translations = {
  Главная: "Home",
  Тренировки: "Workouts",
  Киносписок: "Watchlist",
  Здоровье: "Health",
  Разделы: "Sections",
  "Кино по пятницам": "Friday movie night",
  "Киносписок · 3 участника": "Watchlist · 3 members",
  "3 участника · 42 записи": "3 members · 42 titles",
  ТМ: "TM",
  "Поиск в списке": "Search watchlist",
  Все: "All",
  Хотим: "Want",
  Смотрим: "Watching",
  Пауза: "Paused",
  Посмотрели: "Watched",
  Добавить: "Add",
  Пригласить: "Invite",
  "Здесь пока пусто": "Nothing here yet",
  "Найдите фильм или сериал и добавьте в список — его сразу увидят все участники.":
    "Find a movie or series and add it so everyone can see it.",
  "7 записей · посмотрели 3": "7 titles · 3 watched",
  "Сначала новые": "Newest first",
  Шарада: "Charade",
  "Призрак оперы": "The Phantom of the Opera",
  Объезд: "Detour",
  "Магазинчик ужасов": "The Little Shop of Horrors",
  "Маленький магазинчик ужасов": "The Little Shop of Horrors",
  Генерал: "The General",
  "Его девушка Пятница": "His Girl Friday",
  "План 9 из открытого космоса": "Plan 9 from Outer Space",
  Фильм: "Movie",
  детектив: "mystery",
  комедия: "comedy",
  ужасы: "horror",
  нуар: "noir",
  фантастика: "science fiction",
  Оценки: "Ratings",
  Вы: "You",
  ЛК: "LK",
  ДС: "DS",
  Заметка: "Note",
  "Смотреть с хорошим звуком, саундтрек отдельный восторг.":
    "Watch with good speakers. The soundtrack is a treat.",
  ММ: "LS",
  Ш: "C",
  ЕП: "HG",
  ПО: "PO",
  Г: "G",
  П9: "P9",
};
function translateBoard(root, personal, en) {
  const singular = {
    Хотим: "Хочу",
    Смотрим: "Смотрю",
    Посмотрели: "Посмотрел",
    "7 записей · посмотрели 3": "7 записей · посмотрел 3",
  };
  const words = en ? translations : personal ? singular : {};
  const translate = (text) =>
    text.replace(/[^·,\d]+|\d+,\d+/g, (part) =>
      part.replace(
        part.trim(),
        words[part.trim()] ??
          (en ? part.trim().replace(",", ".") : part.trim()),
      ),
    );
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode,
      t = node.data.trim();
    if (t) node.data = node.data.replace(t, words[t] ?? translate(t));
  }
  if (en)
    root.querySelectorAll("[aria-label]").forEach((el) => {
      const labels = {
        "Сменить тему": "Change theme",
        Уведомления: "Notifications",
        Профиль: "Profile",
      };
      el.ariaLabel = labels[el.ariaLabel] ?? el.ariaLabel;
    });
  if (en) root.querySelectorAll("img").forEach((img) => (img.alt = "Poster"));
}
function registerPart(el, key) {
  el.dataset.ds = "cinema." + key;
  return el;
}
function markBoard(root, phone, empty) {
  const part = registerPart;
  if (phone) {
    const [system, head, tools, tabs, info, rows] = root.children;
    part(system, "phoneStatus");
    part(head, "phoneHeader");
    if (!empty) part(tools.lastElementChild, "add");
    part(root.lastElementChild, "bottom");
    if (empty) {
      part(tabs, "empty");
      return;
    }
    part(tabs, "tabs");
    part(info, "sort");
    [...rows.children].forEach((row, i) => part(row, "phoneRow" + i));
  } else {
    const [nav, page] = root.children,
      [head, body] = page.children,
      [column, panel] = body.children;
    part(nav, "rail");
    nav.firstElementChild.innerHTML = DS.brand();
    part(head, "desktopHeader");
    part(column.firstElementChild, "desktopTabs");
    [...column.children]
      .slice(1)
      .forEach((row, i) => part(row, "desktopRow" + i));
    part(panel, "detail");
    [...panel.children].forEach((el, i) =>
      part(el, ["cover", "description", "status", "ratings", "note"][i]),
    );
  }
}
async function reviewedBoards(dark) {
  const names = dark
    ? ["BLineOkS4Dark", "BLineOkS3Dark", "BDeskW2"]
    : ["BLineOkS4Light", "BLineOkS3Light", "BDeskW2Light"];
  const [phone, empty, desktop] = await Promise.all(names.map(sourceBoard));
  for (const root of [phone, empty, desktop]) {
    markBoard(root, root !== desktop, root === empty);
    root.querySelectorAll("[data-ds]").forEach((el) => {
      const key = el.dataset.ds;
      const title = el.textContent.trim().replace(/\s+/g, " ").slice(0, 44);
      library[key] = [
        6,
        title,
        () => '<div class="cin-source">' + el.outerHTML + "</div>",
      ];
    });
  }
  const first = desktop
    .querySelector('[data-ds="cinema.desktopRow0"]')
    .cloneNode(true);
  first.style.boxShadow = "none";
  first.style.border = desktop.querySelector(
    '[data-ds="cinema.desktopRow1"]',
  ).style.border;
  first.dataset.ds = "cinema.desktopDefault";
  library["cinema.desktopDefault"] = [
    6,
    "Строка без выбора",
    () => '<div class="cin-source">' + first.outerHTML + "</div>",
  ];
  return {
    phone: phone.cloneNode(true),
    empty: empty.cloneNode(true),
    desktop: desktop.cloneNode(true),
  };
}
DS.reviewedMovies = reviewedBoards;

async function renderCinema({
  base,
  state,
  personal,
  title,
  content,
  placeholder,
  fallback,
  emptyMessage,
  noMatches,
  filterPanel,
  en,
  r,
  back,
}) {
  const boards = await reviewedBoards(
    document.documentElement.className === "dark",
  );
  const phone = matchMedia("(max-width: 959px)").matches;
  const detail = base === "W3",
    filters = base === "WL.filters",
    lists = base === "W1";
  const empty = state === "empty" && base === "W2";
  const root = phone ? (empty ? boards.empty : boards.phone) : boards.desktop;
  translateBoard(root, personal, en);
  if (detail && phone) translateBoard(boards.desktop, personal, en);
  const page = phone ? root : root.lastElementChild;
  const head = phone ? page.children[1] : page.firstElementChild;
  const body = phone ? page : page.lastElementChild;
  const column = phone ? page.children[5] : body.firstElementChild;
  const panel = boards.desktop.querySelector("aside");
  const label = phone ? head.children[1] : head.firstElementChild;
  const heading = label.firstElementChild,
    subtitle = label.children[1];
  const wrap = (html) => {
    const el = document.createElement("div");
    el.className = "cin-extra";
    el.innerHTML = html;
    return el;
  };
  root.style.width = "100%";
  root.style.height = "100dvh";
  if (lists) {
    heading.textContent = r("Киносписки", "Watchlists");
    subtitle.textContent = r("Фильмы и сериалы", "Movies and series");
    if (phone)
      page.replaceChildren(
        page.children[0],
        head,
        wrap(content),
        page.lastElementChild,
      );
    else body.replaceChildren(wrap(content));
    const first = root.querySelector(".cin-list");
    if (first) first.dataset.jump = "W2.multiple";
    return root;
  }
  if (personal || state === "long") heading.textContent = title;
  if (personal) subtitle.textContent = r("Только я", "Only me");
  if (state === "multiple") {
    const arrow = wrap(back);
    arrow.classList.add("cin-return");
    arrow.dataset.jump = "W1";
    if (phone) head.firstElementChild.replaceWith(arrow);
    else head.prepend(arrow);
  }
  const toolbar = document.createElement("template");
  toolbar.innerHTML = DS.home(
    "cinema.search",
    r("Поиск в списке", "Search watchlist"),
    r("Фильтры", "Filters"),
    state === "search"
      ? r("Шарада", "Charade")
      : state === "none"
        ? r("Океан", "Ocean")
        : "",
    filters || state === "filtered" || state === "byMember",
  );
  const tools = toolbar.content.firstElementChild;
  if (
    !empty &&
    !detail &&
    !filters &&
    !fallback &&
    ["main", "personal", "multiple"].includes(state)
  ) {
    const quick = DS.home("cinema.quick", r("Оценить", "Rate"));
    if (phone) page.children[4].lastElementChild.outerHTML = quick;
  }
  if (phone) {
    const line = page.children[2];
    const add = empty ? [] : [line.lastElementChild];
    line.replaceChildren(tools, ...add);
    line.removeAttribute("data-ds");
  } else if (!empty) head.lastElementChild.before(tools);
  if (empty) {
    if (!phone) {
      subtitle.textContent = r(
        "3 участника · 0 записей",
        "3 members · 0 titles",
      );
      body.replaceChildren(wrap(emptyMessage));
    }
    return root;
  }
  if (fallback && !detail) {
    if (phone)
      page.replaceChildren(
        page.children[0],
        head,
        wrap(fallback),
        page.lastElementChild,
      );
    else body.replaceChildren(wrap(fallback));
    return root;
  }
  const rows = [...column.children].slice(phone ? 0 : 1);
  const rowTitle = (row) => row.children[2].firstElementChild;
  if (!phone && !detail) {
    rows[0].style.boxShadow = "none";
    rows[0].style.border = rows[1].style.border;
    rows[0].dataset.ds = "cinema.desktopDefault";
  }
  if (state === "long") {
    rowTitle(rows[0]).textContent = r(
      "Невероятные приключения путешественников на краю Вселенной",
      "The Extraordinary Adventures of Travellers at the Edge of the Universe",
    );
    heading.classList.add("cin-truncate");
  }
  if (["search", "filtered", "none", "byMember"].includes(state)) {
    const member = state === "byMember";
    const search = state === "search",
      none = state === "none";
    const query = member
      ? "@lena_k"
      : search
        ? r("Шарада", "Charade")
        : none
          ? r("Океан", "Ocean")
          : r("Комедия", "Comedy");
    const matches = rows.filter((row) =>
      member
        ? rowTitle(row).textContent === r("Шарада", "Charade")
        : !none &&
          (search ? rowTitle(row) : row.children[2].children[1]).textContent
            .toLowerCase()
            .includes(query.toLowerCase()),
    );
    rows.forEach((row) => {
      if (!matches.includes(row)) row.remove();
    });
    const count = r("Найдено: ", "Results: ") + matches.length;
    if (phone) {
      page.children[4].firstElementChild.textContent = count;
      page.children[4].lastElementChild.textContent =
        search || none ? r("Сначала новые", "Newest first") : query + " ×";
    } else {
      const result = wrap(search || none ? count : query + " × · " + count);
      result.classList.add("cin-result");
      column.firstElementChild.after(result);
    }
    if (none) column.append(wrap(noMatches));
  }
  if (phone && !detail && !filters) return root;
  if (filters || (detail && fallback)) {
    const extra = wrap(filters ? filterPanel : fallback);
    extra.classList.add("cin-options");
    if (filters) {
      extra
        .querySelectorAll(".movie-tools button")
        .forEach((button) => (button.dataset.jump = "W2"));
      const groups = extra.querySelectorAll(".cin-block");
      groups[0].lastElementChild.lastElementChild.dataset.jump =
        "WL.filters.sort";
      groups[2].lastElementChild.children[1].dataset.jump = "W2.filtered";
      groups[3].lastElementChild.children[2].dataset.jump =
        "WL.filters.selected";
      const apply = extra.querySelector(".primary");
      if (apply)
        apply.dataset.jump = state === "selected" ? "W2.byMember" : "W2";
      const reset = extra.lastElementChild;
      reset.dataset.jump = "W2";
      if (apply) {
        const actions = document.createElement("div");
        actions.className = "cin-actions";
        actions.append(apply, reset);
        extra.append(actions);
      }
    }
    if (phone) page.replaceChildren(page.children[0], extra);
    else panel.replaceWith(extra);
    return root;
  }
  if (!detail) {
    panel.replaceChildren(
      wrap(
        placeholder +
          DS.home(
            "cinema.quick",
            r("Оценить просмотренные", "Rate watched titles"),
          ),
      ),
    );
    return root;
  }
  const [cover, description, , ratings] = panel.children;
  if (personal) {
    [...ratings.children].slice(2).forEach((el) => el.remove());
    ratings.firstElementChild.textContent = r("Моя оценка", "My rating");
    ratings.lastElementChild.lastElementChild.textContent = "9";
    if (!phone) rows[0].lastElementChild.textContent = "9";
  }
  if (state === "series") {
    const name = r("Северный экспресс", "Northern Express"),
      info = r("Сериал · 2024 · Сезон 2, серия 4", "Series · 2024 · S2 E4");
    description.firstElementChild.textContent = name;
    description.lastElementChild.textContent = info;
    if (!phone) {
      rowTitle(rows[0]).textContent = name;
      rows[0].children[2].lastElementChild.textContent = info;
    }
  }
  if (state === "missing") {
    cover.style.background = "var(--surface-container-high)";
    cover.innerHTML = art.Film;
    cover.style.color = "var(--on-surface-variant)";
    if (!phone)
      rows[0].children[1].style.background = "var(--surface-container-high)";
  }
  if (phone) {
    const bar = wrap(back);
    bar.classList.add("cin-back");
    panel.classList.add("cin-phone-detail");
    page.replaceChildren(page.children[0], bar, panel);
  } else panel.classList.add("cin-scroll");
  return root;
}
