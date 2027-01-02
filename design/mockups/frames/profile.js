(() => {
  const q = new URLSearchParams(location.search),
    en = q.get("lang") === "en",
    r = (ru, eng) => (en ? eng : ru);
  document.documentElement.lang = en ? "en" : "ru";
  document.documentElement.className =
    q.get("theme") === "dark" ? "dark" : "light";
  const { group: g, state: s, id } = profileStates[+q.get("state") || 0],
    is = (...states) => states.includes(s);
  const h = DS.home,
    m = (k, ...args) => h("member." + k, ...args);
  const titles = {
    root: r("Профиль", "Profile"),
    data: r("Личные данные", "Personal details"),
    avatar: r("Аватар", "Avatar"),
    ui: r("Настройки интерфейса", "Interface settings"),
    account: r("Аккаунт", "Account"),
    about: r("О приложении", "About"),
    invite: r("Пригласить в LifeBase", "Invite to LifeBase"),
    feedback: r("Обратная связь", "Feedback"),
    reminders: r("Напоминания", "Reminders"),
    assistants: r("Нейросеть", "AI assistant"),
    friends: r("Друзья", "Friends"),
  };
  const today = r("Сегодня", "Today"),
    sections = r("Разделы", "Sections"),
    cancel = r("Отмена", "Cancel"),
    save = r("Сохранить", "Save"),
    retry = r("Повторить", "Retry"),
    leave = r("Выйти", "Sign out"),
    email = "mira@example.test",
    mail = r("Электронная почта", "Email"),
    name = r("Мира Соколова", "Mira Reed"),
    date = r("14 июня 2027", "June 14, 2027");
  let seq = 0,
    modal = "",
    body = "";
  const btn = (text, v = "primary", status = "") =>
    DS.button("p" + seq++, text, v).replace(
      "<button",
      status
        ? '<button disabled aria-busy="' + (status === "busy") + '"'
        : "<button",
    );
  const soft = (t) => btn(t, "soft"),
    ghost = (t) => btn(t, "ghost"),
    pending = (t) => btn(t, "primary", "busy"),
    p = (t, c = "") => '<p class="' + c + '">' + t + "</p>",
    bad = (t) => p(t, "bad"),
    head = (t) => m("heading", t),
    row = (l, i, v = "", k = "row") => m(k, l, i, v);
  const dialog = (title, msg, yes, no = cancel) =>
    DS.dialog(title, msg, btn(yes), ghost(no));
  const leaving = (msg) =>
    m(
      "save",
      r("Сохранить изменения?", "Save changes?"),
      msg,
      save,
      r("Не сохранять", "Don’t save"),
    );
  const field = (key, title, value, invalid = false) =>
    '<div class="pf-field">' +
    DS.field(key, title, key === "nickname" ? 30 : 100)
      .replace(
        "<input",
        '<input readonly value="' + value + '" aria-invalid="' + invalid + '"',
      )
      .replace(' aria-describedby="' + key + 'Hint"', "") +
    "</div>";
  // A sent message leads back to the profile.
  const root =
      g === "root" || (g === "feedback" && is("sent")) || (g === "friends" && is("menu")),
    details = root || g === "data",
    offline = is("offline"),
    rail = [
      [today, "House"],
      [r("Киносписки", "Watchlists"), "Clapperboard"],
      [r("Тренировки", "Workouts"), "Dumbbell"],
      [r("Здоровье", "Health"), "Activity"],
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
      rail.map(([t, i]) => h("menu.default", t, i)).join("") +
      h("menu.active", titles.root, "UserRound") +
      "</nav>",
  );
  if (root)
    main.insertAdjacentHTML("afterend", h("bar.bottom", today, sections));
  const avatar =
    (root && is("photo")) || (g === "avatar" && is("photo", "error")) ? 0 : 3;
  const displayName =
    root && is("long")
      ? r(
          "Александра Константинова-Воскресенская",
          "Alexandra Montgomery-Winterbourne",
        )
      : name;
  const username =
    root && is("long")
      ? "alexandra_montgomery_winter"
      : g === "data" && is("locked")
        ? "mira_sky"
        : "mira_demo";
  const person = m(
    "identity",
    displayName,
    username,
    avatar,
    titles.avatar,
  );
  const item = (key, i, v = "") =>
    row(titles[key], i, v, g === key ? "current" : "row");
  const warning = h(
    "offline",
    r("Нет сети", "You’re offline"),
    g === "about"
      ? ""
      : r("Подключитесь, чтобы внести изменения", "Reconnect to make changes"),
    r("Обновить", "Refresh"),
  );
  let menu =
    person +
    m(
      "group",
      item("ui", "Settings", en ? "EN" : "RU") +
        item("reminders", "Bell") +
        item("assistants", "Spark") +
        row(sections, "Inbox").replace(
          'class="pf-row',
          'class="desktop pf-row',
        ) +
        item(
          "friends",
          "UsersRound",
          // The other pages of the profile are drawn without a request.
          g !== "friends" || is("accepted", "declined", "gone", "empty", "loading", "failed")
            ? ""
            : is("several")
              ? r("3 запроса", "3 requests")
              : r("1 запрос", "1 request"),
        ) +
        item("invite", "Mail") +
        // Gone once the app is installed. Chrome and Edge answer with their own window.
        (is("installed")
          ? ""
          : row(r("Установить приложение", "Install the app"), "Download")),
    ) +
    m(
      "group",
      item("account", "UserRound") +
        item("feedback", "MessageSquare") +
        item("about", "CircleAlert"),
    ) +
    row(leave, "LogOut", "", "exit");
  if (root) {
    if (is("loading")) menu = m("skeleton");
    if (is("error"))
      menu =
        h(
          "summary.CircleAlert",
          r("Профиль не загрузился", "Couldn’t load profile"),
          r(
            "Проверьте подключение и попробуйте ещё раз.",
            "Check your connection and try again.",
          ),
        ) + btn(retry);
    if (is("signout", "unsynced"))
      modal = dialog(
        r("Выйти из LifeBase?", "Sign out of LifeBase?"),
        is("unsynced")
          ? r(
              "Есть неотправленные изменения. При выходе они будут потеряны. Чтобы сохранить их, останьтесь и дождитесь синхронизации.",
              "Unsynced changes will be lost. Stay signed in until sync finishes to keep them.",
            )
          : r(
              "Для доступа к данным потребуется снова войти.",
              "Sign back in to access your data.",
            ),
        leave,
        r("Остаться", "Stay signed in"),
      );

    // Only where the browser has no installation window of its own.
    const guide = (...steps) =>
      (modal = h(
        "sheet",
        r("Установить приложение", "Install the app"),
        steps.join(""),
        r("Закрыть", "Close"),
      ));
    const step = (...args) => h("journey.stepButton", ...args);
    if (is("ios"))
      guide(
        step(
          1,
          r("Нажмите «Поделиться»", "Tap Share"),
          r(
            "Если кнопки не видно, сначала нажмите «…» рядом с адресом.",
            "If you don’t see it, tap … next to the address first.",
          ),
          "Share",
        ),
        step(
          2,
          r("Выберите «На экран „Домой“»", "Choose Add to Home Screen"),
          r("Пункт ниже в списке.", "It is further down the list."),
          "HomeAdd",
        ),
        step(
          3,
          r("Нажмите «Добавить»", "Tap Add"),
          r(
            "«Открывать как веб-приложение» оставьте включённым.",
            "Leave Open as Web App on.",
          ),
          "",
        ),
        p(
          r(
            "Нет такого пункта? Откройте LifeBase в Safari. После установки может понадобиться войти ещё раз.",
            "No such item? Open LifeBase in Safari. You may need to sign in again after installing.",
          ),
          "pf-hint",
        ),
      );
    if (is("android"))
      guide(
        step(
          1,
          r("Откройте меню браузера", "Open the browser menu"),
          r("В Chrome это три точки вверху справа.", "In Chrome it is the three dots at the top right."),
          "Dots",
        ),
        step(
          2,
          r("Выберите «Установить приложение»", "Choose Install app"),
          r(
            "Пункт может называться «Добавить на главный экран».",
            "It may be called Add to Home screen.",
          ),
          "InstallPhone",
        ),
        step(
          3,
          r("Подтвердите установку", "Confirm"),
          r(
            "LifeBase появится среди приложений.",
            "LifeBase will appear among your apps.",
          ),
          "",
        ),
      );
    // Computers differ by browser, so these are rows and not steps.
    if (is("computer"))
      guide(
        step(
          0,
          "Chrome, Edge",
          r(
            "Нажмите значок установки справа в адресной строке.",
            "Click the install icon at the right of the address bar.",
          ),
          "InstallHere",
        ),
        step(
          0,
          r("Safari на Mac", "Safari on a Mac"),
          r(
            "Откройте «Файл» и выберите «Добавить в Dock».",
            "Open File and choose Add to Dock.",
          ),
          "",
        ),
        step(
          0,
          r("Firefox на Windows", "Firefox on Windows"),
          r(
            "Нажмите значок веб-приложения в адресной строке.",
            "Click the web app icon in the address bar.",
          ),
          "",
        ),
      );
    if (is("installed"))
      menu =
        DS.toast(r("LifeBase установлен", "LifeBase is installed")) + menu;
    if (is("exitError"))
      menu =
        bad(
          r(
            "Не удалось выйти. Повторите попытку.",
            "Sign-out failed. Try again.",
          ),
        ) + menu;
  }
  if (details) {
    const edit = !root && is("name", "saving", "invalid", "error", "leave"),
      nick =
        !root && is("nick", "format", "taken", "free", "reserved", "confirm"),
      invalid = nick && is("format", "taken", "reserved");
    const nameLabel = r("Имя", "Name"),
      nickLabel = r("Никнейм", "Username");
    body =
      row(
        r("Изменить аватар", "Change avatar"),
        "UserRound",
        "",
        "editAvatar",
      ) +
      (offline
        ? m("readonly", nameLabel, displayName)
        : field(
            "name",
            nameLabel,
            edit && is("invalid") ? "" : edit ? r("Мира", "Mira") : displayName,
            edit && is("invalid"),
          )) +
      (edit && is("invalid") ? bad(r("Введите имя.", "Enter a name.")) : "") +
      (offline || is("locked")
        ? m("readonly", nickLabel, username)
        : field(
            "nickname",
            nickLabel,
            nick
              ? is("format")
                ? "mi!"
                : is("reserved")
                  ? "admin"
                  : "mira_sky"
              : username,
            invalid,
          ));
    const hints = {
      format: r(
        "От 3 до 30 символов. Латинские буквы, цифры и подчёркивание.",
        "Use 3–30 letters A–Z, numbers or underscores.",
      ),
      reserved: r("Этот никнейм зарезервирован.", "This username is reserved."),
      taken: r("Этот никнейм уже занят.", "Username taken."),
      free: r("Никнейм свободен.", "Username available."),
      nick: r("Проверяем…", "Checking…"),
      locked:
        r("Следующая смена доступна с ", "You can change it again on ") + date,
    };
    body +=
      (hints[s]
        ? p(hints[s], invalid ? "bad" : is("free") ? "good" : "")
        : p(
            r(
              "Имя и никнейм видят друзья и участники общих списков.",
              "Friends and people in shared lists see your name and username.",
            ),
          )) +
      m("readonly", mail, email) +
      p(r("Эту почту видите только вы.", "Only you can see this email."));
    if (is("confirm"))
      modal = dialog(
        r("Сменить никнейм?", "Change username?"),
        r(
          "Новый никнейм — @mira_sky. Повторно изменить его можно через 30 дней, с ",
          "Your new username will be @mira_sky. You can change it again in 30 days, on ",
        ) +
          date +
          ".",
        save,
      );
    if (is("leave"))
      modal = leaving(r("Новое имя — Мира.", "Your new name will be Mira."));
    if (edit && is("error"))
      body += bad(
        r(
          "Имя не сохранено. Попробуйте снова.",
          "Couldn’t save your name. Try again.",
        ),
      );
    if (root && is("error")) body = "";
    if (root && is("loading")) body = h("task.loading").repeat(3);
  }
  if (g === "avatar") {
    const photo = is("photo", "crop", "upload", "error"),
      pick = is("choose", "discard");
    const n = pick ? 6 : photo ? 0 : 3;
    body =
      m("preview", n) +
      btn(
        r("Загрузить фото", "Upload photo"),
        pick ? "soft" : "primary",
        offline ? "off" : "",
      ) +
      (is("photo") ? soft(r("Удалить фото", "Remove photo")) : "");
    if (is("invalid", "error"))
      body += bad(
        is("invalid")
          ? r(
              "Не удалось открыть изображение. Выберите другой файл.",
              "Can’t open this image. Choose another file.",
            )
          : r(
              "Загрузка не удалась. Прежнее фото сохранено.",
              "Upload failed. Your previous photo is unchanged.",
            ),
      );
    body +=
      head(r("Стандартные аватары", "Default avatars")) +
      '<div class="pf-grid">' +
      Array.from({ length: 12 }, (_, i) =>
        m(i + 1 === n ? "selected" : "choice", i + 1),
      ).join("") +
      "</div>";
    if (is("crop", "upload"))
      body =
        m("crop", r("Масштаб", "Zoom")) +
        p(
          r(
            "Перемещайте фото внутри круга. Ползунок меняет масштаб.",
            "Move the photo inside the circle. Use the slider to zoom.",
          ),
        );
  }
  if (is("discard"))
    modal = leaving(
      r("Новый аватар ещё не сохранён.", "Your new avatar isn’t saved yet."),
    );
  if (g === "ui") {
    const opts = (labels, selected) =>
      '<div class="group ' +
      (labels.length === 3 ? "choices" : "") +
      '">' +
      labels
        .map((l, i) => DS.option("opt" + seq++, l, i === selected))
        .join("") +
      "</div>";
    const zone = r("Часовой пояс", "Time zone"),
      berlin = r("Берлин", "Berlin"),
      london = r("Лондон", "London"),
      device = r("Использовать пояс устройства", "Use device time zone");
    body =
      head(r("Язык", "Language")) +
      opts(["Русский", "English"], +en) +
      head(r("Тема", "Theme")) +
      opts(
        [r("Системная", "System"), r("Светлая", "Light"), r("Тёмная", "Dark")],
        is("light") ? 1 : is("dark") ? 2 : 0,
      ) +
      head(zone) +
      row(
        is("saved") ? london : berlin,
        "Clock",
        is("saved") ? "14:30 · UTC+1" : "15:30 · UTC+2",
        "zone",
      );
    if (
      is("light", "dark") &&
      is("dark") !== (document.documentElement.className === "dark")
    )
      body += DS.notice(r("Применяем тему…", "Applying theme…"));
    if (is("zone", "search", "empty", "manual")) {
      const results = is("empty")
        ? p(
            r(
              "Города не найдены. Измените запрос.",
              "No cities found. Try another search.",
            ),
          )
        : m(
            "group",
            [
              [london, "UTC+1"],
              [berlin, "UTC+2"],
              [r("Токио", "Tokyo"), "UTC+9"],
              [r("Париж", "Paris"), "UTC+2"],
              [r("Дубай", "Dubai"), "UTC+4"],
              [r("Сеул", "Seoul"), "UTC+9"],
            ]
              .slice(0, is("search") ? 1 : 6)
              .map(([city, offset]) =>
                DS.choice("zone" + seq++, city, city === berlin, offset),
              )
              .join(""),
          );
      modal = m(
        "picker",
        zone,
        (is("manual")
          ? bad(
              r(
                "Не удалось определить пояс. Найдите город.",
                "Can’t detect time zone. Search for a city.",
              ),
            )
          : soft(device)) +
          field(
            "city",
            r("Найти город", "Find a city"),
            is("empty") ? "zzz" : is("search") ? r("Лон", "Lon") : "",
          ) +
          results,
        ghost(cancel),
      );
    }
    if (is("device"))
      modal = dialog(
        r("Сменить часовой пояс?", "Change time zone?"),
        r(
          "На устройстве: Лондон, 14:30. В профиле: Берлин, 15:30.",
          "On this device: London, 14:30. In your profile: Berlin, 15:30.",
        ),
        r("Применить", "Apply"),
      );
    if (is("saved"))
      body += DS.toast(r("Часовой пояс изменён", "Time zone updated"));
    if (is("error"))
      body += bad(
        r(
          "Изменение не сохранено. Возвращено прежнее значение.",
          "Couldn’t save. Previous setting restored.",
        ),
      );
  }
  if (g === "invite") {
    const create = r("Создать приглашение", "Create invite"),
      revoke = r("Отозвать", "Revoke"),
      link = "https://example.test/i/demo",
      until = r("До 19 мая, 18:00", "Until May 19, 18:00");
    body =
      p(
        r(
          "По одноразовой ссылке один человек сможет зарегистрироваться в LifeBase, и вы сразу станете друзьями. Доступ к киноспискам она не даёт.",
          "One person can use this link to join LifeBase. You will be friends at once. It doesn’t give access to watchlists.",
        ),
      ) +
      (is("pending")
        ? pending(r("Создаём…", "Creating…"))
        : btn(create, "primary", offline || is("limit") ? "off" : ""));
    if (is("link"))
      body =
        m("qr") +
        p(until) +
        m(
          "copy",
          r("Ссылка", "Link"),
          link,
          r("Копировать ссылку", "Copy link"),
        ) +
        p(
          r(
            "Сохраните ссылку: позже её нельзя будет открыть.",
            "Save the link: you can’t open it later.",
          ),
        ) +
        btn(r("Поделиться", "Share")) +
        btn(r("Сохранить QR-код", "Save QR code"), "soft") +
        ghost(r("Готово", "Done"));
    else {
      if (is("error"))
        body += bad(
          r(
            "Не удалось создать ссылку. Попробуйте позже.",
            "Couldn’t create link. Try again later.",
          ),
        );
      if (is("limit"))
        body += DS.notice(
          r(
            "Открыто 5 ссылок, больше нельзя. Отзовите одну, чтобы создать новую.",
            "5 links are open, the most allowed. Revoke one to create another.",
          ),
        );
      if (is("revoked"))
        body += DS.toast(r("Приглашение отозвано", "Invite revoked"));
      body +=
        head(r("Активные", "Active")) +
        (is("empty", "pending", "revoked")
          ? p(r("Нет активных ссылок", "No active links"))
          : m(
              "group",
              // The link itself is shown once, so an open one can only be revoked.
              row(revoke, "X", until, "exit") +
                row(revoke, "X", r("До 21 мая, 9:30", "Until May 21, 9:30"), "exit"),
            )) +
        head(r("Пришли по вашему приглашению", "Joined by your invitation")) +
        (is("empty", "pending")
          ? p(r("Пока никого", "Nobody yet"))
          : m(
              "accepted",
              r("Лев Орлов", "Leo Marsh"),
              r("12 мая 2027", "May 12, 2027"),
            ));
      if (is("revoke"))
        modal = dialog(
          r("Отозвать приглашение?", "Revoke invite?"),
          r(
            "Ссылка сразу перестанет работать.",
            "The link will stop working immediately.",
          ),
          revoke,
        );
    }
  }
  if (g === "account") {
    const del = r("Удалить аккаунт", "Delete account"),
      expanded = is("expand", "invalid", "ready", "pending", "error");
    body =
      m("readonly", mail, email) +
      p(r("Вход через Google", "Signed in with Google")) +
      row(del, "CircleAlert", "", expanded ? "collapse" : "expand");
    if (expanded)
      body +=
        p(
          r(
            "Вы сразу выйдете из LifeBase. Если войти снова в течение 30 дней, удаление отменится само.",
            "You’ll be signed out immediately. If you sign in again within 30 days, the deletion is cancelled automatically.",
          ),
        ) +
        p(
          r(
            "Через 30 дней личные данные и оценки будут удалены. Общие списки перейдут участнику с наибольшим стажем. Списки без других участников будут удалены.",
            "After 30 days your personal data and ratings will be deleted. Shared lists pass to the longest-standing member. Lists without other members will be deleted.",
          ),
        ) +
        p(
          r(
            "Для подтверждения введите свою почту.",
            "Enter your email to confirm.",
          ),
        ) +
        field(
          "verify",
          mail,
          is("expand") ? "" : is("invalid") ? "mia@example.test" : email,
          is("invalid"),
        ) +
        (is("invalid")
          ? bad(r("Почта не совпадает", "Email doesn’t match"))
          : "") +
        m(
          "delete." +
            (is("pending")
              ? "busy"
              : is("ready", "error")
                ? "ready"
                : "disabled"),
          is("pending") ? r("Отправляем…", "Submitting…") : del,
        ) +
        (is("error")
          ? bad(
              r(
                "Удаление не назначено. Попробуйте позже.",
                "Deletion wasn’t scheduled. Try again later.",
              ),
            )
          : "");
  }
  if (g === "about") {
    const news = r("Что нового", "What’s new"),
      privacy = r("Конфиденциальность", "Privacy");
    body =
      "<header>" +
      DS.brand() +
      "</header>" +
      m(
        "group",
        m("release", news) +
          // Both open the full pages AUTH.privacy and AUTH.terms.
          row(privacy, "UserRound") +
          row(r("Условия использования", "Terms of use"), "Document") +
          row("TMDB", "Film"),
      ) +
      m(
        "versions",
        r("Сайт", "Website") +
          " 1.2.0<br>" +
          r("Сервер", "Server") +
          " " +
          (offline ? r("недоступен", "unavailable") : "1.2.1"),
      );
    if (is("tmdb"))
      modal = DS.dialog(
        "TMDB",
        r(
          "Данные о фильмах предоставляет TMDB. Приложение не одобрено и не сертифицировано TMDB.",
          "This product uses the TMDB API but is not endorsed or certified by TMDB.",
        ),
        btn(r("Закрыть", "Close")),
        "",
      );
  }
  if (g === "feedback") {
    const idea = is("idea"),
      send = r("Отправить", "Send"),
      add = r("Добавить фото", "Add a photo"),
      remove = r("Убрать фото", "Remove the photo"),
      off = offline || is("pending") ? "disabled" : "";
    const again = {
      photo: r(
        "Этот файл не картинка. Подойдут картинки в формате JPEG, PNG или WebP.",
        "This file is not a supported picture. Use JPEG, PNG or WebP.",
      ),
      limit: r(
        "На сегодня сообщений достаточно. Текст останется здесь, пока вы не закроете страницу.",
        "That is enough messages for today. Your text stays here until you close the page.",
      ),
      error: r(
        "Не удалось отправить. Текст и фото на месте, попробуйте ещё раз.",
        "Couldn’t send. Your text and photos are still here, try again.",
      ),
    }[s];
    body =
      '<div class="group">' +
      [r("Ошибка", "Problem"), r("Идея", "Idea")]
        .map((label, i) => DS.option("kind" + i, label, i === +idea))
        .join("") +
      "</div>" +
      m(
        "area",
        idea ? r("Ваша идея", "Your idea") : r("Что случилось", "What happened"),
        idea
          ? ""
          : r(
              "Отметил подход, вышел из тренировки и вернулся. Отметки нет, хотя таймер шёл.",
              "I ticked a set, left the workout and came back. The tick was gone, though the timer kept running.",
            ),
      ) +
      p(
        idea
          ? r(
              "Чего не хватает или что сделать удобнее.",
              "What is missing or could be easier.",
            )
          : r(
              "Что вы делали и что пошло не так.",
              "What you were doing and what went wrong.",
            ),
        "pf-about-field",
      ) +
      m(
        "photos",
        idea
          ? m("firstPhoto", add, off)
          : m("photo", 1, remove) + m("photo", 2, remove) + m("addPhoto", add, off),
      ) +
      (is("photo") ? bad(again) : "") +
      p(
        r(
          "С сообщением уйдут ваши имя и ник, версия LifeBase, язык, тема и сведения об устройстве: браузер, система, модель, размер экрана.",
          "Sent with your message: your name and username, the LifeBase version, language, theme and device details (browser, system, model, screen size).",
        ),
        "pf-about-field",
      ) +
      (is("limit", "error") ? bad(again) : "") +
      (is("pending")
        ? pending(r("Отправляем…", "Sending…"))
        : btn(send, "primary", off || idea ? "off" : ""));
    if (is("leave"))
      modal = m(
        "save",
        r("Отправить сообщение?", "Send the message?"),
        r("Вы ещё не отправили его.", "You haven’t sent it yet."),
        send,
        r("Не отправлять", "Don’t send"),
      );
  }
  if (g === "reminders") {
    const health = r("Здоровье", "Health"),
      lists = r("Киносписки", "Watchlists"),
      weight = r("Вес", "Weight"),
      day = r("День", "Day"),
      week = r("Неделя", "Week"),
      often = [day, week, r("2 недели", "2 weeks"), r("Месяц", "Month")],
      levels = [r("Низкая", "Low"), r("Обычная", "Normal"), r("Высокая", "High")],
      importance = (level) =>
        [
          r("Низкая важность", "Low importance"),
          r("Обычная важность", "Normal importance"),
          r("Высокая важность", "High importance"),
        ][level],
      setting = (tone, glyph, name, rule, level, on = true, to = "") =>
        h(
          "reminder.setting",
          tone,
          glyph,
          name,
          on ? rule : r("Отключено", "Off"),
          (tone === "health" ? health : lists) + (on ? " · " + importance(level) : ""),
          on,
          offline,
          to && "profile.html#PROFILE.reminders." + to,
        );
    const rowOf = (weekly) =>
      setting(
        "health",
        "Scale",
        weight,
        weekly
          ? r("Раз в неделю · следующее 21 июня", "Every week · next on June 21")
          : r("Каждый день", "Every day"),
        2,
        true,
        "daily",
      );
    body =
      p(
        r(
          "Чем важнее напоминание, тем выше оно на «Сегодня». Любое можно отключить.",
          "The more important a reminder, the higher it stands on Today. Any of them can be switched off.",
        ),
      ) +
      h(
        "reminder.group",
        r("По расписанию", "On a schedule"),
        r(
          "Приходят в свой день. Сделали, и до следующего раза тихо.",
          "They come on their day. Once done, they stay quiet until the next one.",
        ),
      ) +
      rowOf(is("saved")) +
      h(
        "reminder.group",
        r("По событию", "After an event"),
        r(
          "Приходят, когда что-то ждёт вас, и уходят сами, когда дело сделано.",
          "They come when something waits for you and leave by themselves once it is done.",
        ),
      ) +
      setting(
        "watchlist",
        "Play",
        r("Продолжить просмотр", "Keep watching"),
        r("Пока есть начатый фильм или сериал", "While a film or a series is started"),
        1,
        true,
        "event",
      ) +
      setting(
        "watchlist",
        "Star",
        r("Оценить просмотренное", "Rate watched titles"),
        r("Пока есть фильмы без оценки", "While a watched title has no rating"),
        0,
        !is("off"),
        "event",
      );
    if (is("empty"))
      body =
        h(
          "summary.Inbox",
          r("Напоминаний пока нет", "No reminders yet"),
          r(
            "Они появятся, когда вы включите разделы.",
            "They come with the sections you enable.",
          ),
        ) + btn(r("Открыть разделы", "Browse sections"));
    if (is("loading")) body = h("task.loading").repeat(3);
    if (is("failed"))
      body =
        h(
          "summary.CircleAlert",
          r("Напоминания не загрузились", "Couldn’t load reminders"),
          r(
            "Проверьте подключение и попробуйте ещё раз.",
            "Check your connection and try again.",
          ),
        ) + btn(retry);

    // Settings of one reminder open in a sheet: when it comes and how important it is.
    const question = (...args) => h("reminder.question", ...args);
    const level = (n) =>
      question(
        r("Важность", "Importance"),
        levels,
        n,
        r(
          "Когда нет тренировки, самое важное становится главным.",
          "Without a workout the most important one leads the day.",
        ),
      );
    // Every change is saved at once, so there is no Save and nothing to ask on the way out.
    // A reminder that differs from its own defaults has a button that brings them back.
    const form = (tone, name, content, changed = false) =>
      h(
        "sheet",
        name,
        content +
          (changed
            ? h(
                "reminder.reset",
                r("Вернуть базовые настройки", "Restore the defaults"),
                r("Каждый день, высокая важность", "Every day, high importance"),
              )
            : ""),
        r("Закрыть", "Close"),
      ).replace(
        'class="app-sheet"',
        'class="app-sheet rm-form ' + tone + '"',
      );
    const when = r("Первое напоминание", "First reminder");
    if (is("daily"))
      modal = form(
        "health",
        weight,
        question(
          r("Как часто", "How often"),
          often,
          0,
          r(
            "Запишете вес, и до завтра напоминания не будет.",
            "Log your weight, and it stays quiet until tomorrow.",
          ),
        ) + level(2),
      );
    if (is("weekly", "date", "error"))
      modal = form(
        "health",
        weight,
        (is("error")
          ? bad(
              r(
                "Изменение не сохранено. Возвращено прежнее значение.",
                "Couldn’t save. Previous setting restored.",
              ),
            )
          : "") +
          question(r("Как часто", "How often"), often, 1) +
          field(
            "start",
            when,
            is("date") ? r("7 июня 2027", "June 7, 2027") : r("21 июня 2027", "June 21, 2027"),
            is("date"),
          ) +
          (is("date")
            ? bad(r(
                "Выберите сегодняшний день или позже. Пока действует прежняя дата.",
                "Choose today or a later day. Until then the previous date stays.",
              ))
            : p(
                r(
                  "Дальше каждый понедельник: 28 июня, 5 июля.",
                  "Then every Monday: June 28, July 5.",
                ),
              )) +
          level(2),
        true,
      );
    if (is("event"))
      modal = form(
        "watchlist",
        r("Оценить просмотренное", "Rate watched titles"),
        p(
          r(
            "Приходит, пока есть просмотренное без вашей оценки. Оцените всё, и напоминание уйдёт само.",
            "It comes while a watched title has no rating of yours. Rate them all, and it leaves by itself.",
          ),
        ) + level(0),
      );
    // No section of today counts days after an event. The part waits for the new ones, and
    // each brings its own words: what has not been done, and what starts the count again.
    if (is("since"))
      modal = form(
        "",
        r("Название напоминания", "Name of the reminder"),
        h(
          "reminder.days",
          r("Напомнить, если этого не было", "Remind me if it hasn’t happened for"),
          [
            r("3 дня", "3 days"),
            r("7 дней", "7 days"),
            r("14 дней", "14 days"),
            r("30 дней", "30 days"),
            r("Свой срок", "Another"),
          ],
          1,
          r(
            "Сделаете, и отсчёт начнётся заново.",
            "Once it’s done, the count starts again.",
          ),
        ) + level(1),
      );
  }
  if (g === "assistants" || g === "connect") {
    // Made-up examples: a member can connect any of them.
    const former = "Claude",
      chat = "ChatGPT",
      program = "Codex",
      // One consent for everything: the switch is off until the member turns it on.
      everything = (on) =>
        '<div class="pf-may">' +
        h(
          "expense.remember",
          r("Доступ ко всем разделам", "Access to every section"),
          r(
            "Сможет всё, что можете вы: смотреть, добавлять, менять и удалять.",
            "It can do whatever you can: see, add, change and delete.",
          ),
          on,
          "",
          offline,
        ) +
        "</div>",
      note = (text) => h("text.body", text),
      fact = (title, value) => h("journey.row", title, value),
      step = (...args) => h("journey.step", ...args),
      connect = r("Подключить", "Connect"),
      asks = r(
        "Спросит вас, прежде чем что-то удалить или заменить, поручить дело другу или ответить ему, написать в «Обратную связь», включить или выключить раздел.",
        "It asks you before it deletes or replaces something, hands something to a friend or answers one, sends feedback, or turns a section on or off.",
      ),
      closed = r(
        "Не увидит выключенные разделы, вашу почту, приглашения, фото, названия фильмов и сериалов из TMDB.",
        "It does not see sections that are off, your email address, invitations, photos, or the names of movies and shows from TMDB.",
      ),
      disconnect = r("Отключить", "Disconnect");
    if (g === "assistants") {
      const isKey = is("byKey"),
        who = isKey ? program : former;
      const ways =
        head(r("По ссылке", "By a link")) +
        note(
          r(
            "Для чатов и программ, в которые можно добавить свой сервис по адресу.",
            "For chats and programs that let you add a service of your own by its address.",
          ),
        ) +
        step(
          1,
          r("Скопируйте адрес LifeBase", "Copy the address of LifeBase"),
          "",
          m(
            "copy",
            r("Адрес", "Address"),
            "https://example.test/mcp",
            r("Скопировать адрес", "Copy address"),
          ),
        ) +
        step(
          2,
          r("Добавьте его в нейросеть", "Add it to the assistant"),
          r(
            "В её настройках найдите, где добавляют свои сервисы: «Коннекторы», «Плагины» или «Подключённые приложения». Откроется LifeBase и спросит, пустить ли нейросеть.",
            "In its settings find the place for services of your own: Connectors, Plugins or Connected Apps. LifeBase opens and asks whether to let the assistant in.",
          ),
        ) +
        step(
          3,
          r("Напишите ей", "Write to it"),
          r(
            "Скажите, что нужно: «Что у меня сегодня?», «Добавь молоко в покупки». Можно приложить выписку или фото чека.",
            "Say what you need: “What is on for today?”, “Add milk to the shopping list”. You can attach a statement or a photo of a receipt.",
          ),
        ) +
        '<p class="pf-note">' +
        r(
          "Сейчас подходят ChatGPT, Gemini и Claude. Добавлять свои сервисы они разрешают не на всех тарифах и не во всех странах.",
          "ChatGPT, Gemini and Claude work now. They let you add services of your own only on some plans and in some countries.",
        ) +
        "</p>" +
        head(r("По ключу", "By a key")) +
        note(
          r(
            "Для программ на компьютере, которые по ссылке не подключаются. Вы получите готовую инструкцию с ключом и отправите её первым сообщением.",
            "For programs on a computer that cannot connect by a link. You get ready instructions with a key and send them as the first message.",
          ),
        ) +
        btn(r("Создать ключ", "Create key"), "soft", offline ? "off" : "");
      const intro = note(
        r(
          "Подключите свою нейросеть, и она сможет в ваших разделах всё, что можете вы: собрать день, записать дела, добавить чеки, вести список покупок, отметить тренировку.",
          "Connect your own AI assistant, and it can do in your sections whatever you can: put a day together, write down errands, add receipts, keep the shopping list, log a workout.",
        ),
      );
      const done = [
        [r("Изменила дело в плане", "Changed the plan"), r("Сегодня, 14:05", "Today, 2:05 PM")],
        [r("Изменила список покупок", "Changed the shopping list"), r("Сегодня, 14:03", "Today, 2:03 PM")],
        [r("Удалила рецепт", "Deleted a recipe"), r("Вчера, 20:40", "Yesterday, 8:40 PM")],
        [r("Записала тренировку", "Logged a workout"), r("Вчера, 20:38", "Yesterday, 8:38 PM")],
        [r("Добавила чеки · не получилось", "Added receipts · failed"), r("9 июня, 11:20", "June 9, 11:20 AM")],
      ];
      const log = (rows) =>
        rows.map(([title, value]) => fact(title, value)).join("");
      const about =
        head(who) +
        fact(
          r("Подключена", "Connected"),
          is("new")
            ? r("Сегодня, по ссылке", "Today, by a link")
            : isKey
              ? r("1 июня, по ключу", "June 1, by a key")
              : r("26 мая, по ссылке", "May 26, by a link"),
        ) +
        fact(
          r("Последний раз", "Last used"),
          is("new") ? r("Ещё не заходила", "Not yet") : r("Сегодня, 14:05", "Today, 2:05 PM"),
        ) +
        fact(
          r("Можно", "Allowed"),
          r("Всё в ваших разделах", "Everything in your sections"),
        ) +
        (isKey
          ? fact(r("Ключ работает", "The key works"), r("До 30 августа", "Until August 30"))
          : note(
              r(
                "Отключится сама, если не пользоваться ею 60 дней.",
                "It disconnects by itself after 60 days without use.",
              ),
            ) +
            note(
              r(
                "Видит не все разделы? Обновите LifeBase в её настройках или удалите там и добавьте заново. Потом начните новый чат.",
                "If it doesn’t see all your sections, refresh LifeBase in its settings, or remove it there and add it again. Then start a new chat.",
              ),
            ));
      const connected =
        (is("new")
          ? DS.notice(
              r(
                "Готово. Напишите ей, что нужно, например: «Что у меня в плане на сегодня?»",
                "Done. Write to it what you need, for example: “What is in my plan for today?”",
              ),
            )
          : "") +
        about +
        head(r("Что она меняла", "What it has changed")) +
        (is("new")
          ? note(r("Пока ничего", "Nothing yet"))
          : log(done.slice(0, 3)) + soft(r("Показать всё · 18", "Show all · 18"))) +
        m(
          "group",
          // What the second row opens goes right under it.
          row(disconnect, "X", "", "exit") +
            row(
              r("Подключить другую", "Connect another one"),
              "Repeat",
              "",
              is("another", "replace") ? "collapse" : "expand",
            ),
        ) +
        (is("another", "replace")
          ? note(
              r(
                "Работает одна нейросеть. Новая заменит «Claude», и та потеряет доступ.",
                "One assistant works at a time. A new one replaces Claude, which loses access.",
              ),
            ) + ways
          : "");
      const isFirst = is("first", "key", "creating", "keyError", "ready", "copied", "manual", "off");
      body = isFirst ? intro + ways : connected;
      if (is("off"))
        body = DS.toast(r("Нейросеть отключена", "Assistant disconnected")) + body;
      if (is("loading")) body = h("task.loading").repeat(3);
      if (is("failed"))
        body =
          h(
            "summary.CircleAlert",
            r("Не удалось загрузить", "Couldn’t load"),
            r(
              "Проверьте подключение и попробуйте ещё раз.",
              "Check your connection and try again.",
            ),
          ) + btn(retry);

      if (is("key", "replace", "creating", "keyError"))
        modal = h(
          "sheet",
          r("Новый ключ", "New key"),
          (is("replace")
            ? DS.notice(
                r(
                  "Сейчас подключена «Claude». Как только ключ будет готов, она потеряет доступ.",
                  "Claude is connected now. It loses access as soon as the key is ready.",
                ),
              )
            : "") +
            field("assistant", r("Название", "Name"), program) +
            everything(!is("replace")) +
            note(asks) +
            note(closed) +
            note(
              r(
                "Ключ работает 90 дней, потом понадобится новый.",
                "The key works for 90 days, then you need a new one.",
              ),
            ) +
            (is("keyError")
              ? bad(
                  r(
                    "Ключ не создан. Попробуйте ещё раз.",
                    "The key wasn’t created. Try again.",
                  ),
                )
              : "") +
            (is("creating")
              ? pending(r("Создаём…", "Creating…"))
              : btn(r("Создать ключ", "Create key"), "primary", is("replace") ? "off" : "")) +
            ghost(cancel),
        );
      if (is("ready", "copied", "manual"))
        modal = h(
          "sheet",
          r("Инструкция готова", "Instructions are ready"),
          note(
            r(
              "Отправьте её своей нейросети первым сообщением.",
              "Send them to your assistant as the first message.",
            ),
          ) +
            // The text is long, so it shows only when it has to be copied by hand.
            (is("manual")
              ? m(
                  "area",
                  r("Инструкция с ключом", "Instructions with the key"),
                  r(
                    "Ты подключена к LifeBase. Адрес: https://example.test/api/v1/assistant. Ключ: lbk_demo…",
                    "You are connected to LifeBase. Address: https://example.test/api/v1/assistant. Key: lbk_demo…",
                  ),
                  true,
                ) +
                bad(
                  r(
                    "Не получилось скопировать. Выделите текст и скопируйте его вручную.",
                    "Couldn’t copy. Select the text and copy it by hand.",
                  ),
                )
              : "") +
            note(
              r(
                "Внутри ключ от ваших разделов, и скопировать его можно только сейчас. Отправьте этот текст только своей нейросети и никому больше.",
                "The key to your sections is inside, and you can copy it only now. Send this text to your assistant and to nobody else.",
              ),
            ) +
            btn(
              is("copied") ? r("Скопировано", "Copied") : r("Скопировать инструкцию", "Copy instructions"),
              is("copied") ? "soft" : "primary",
            ) +
            (is("copied") ? btn(r("Готово", "Done")) : ghost(r("Готово", "Done"))),
        );
      if (is("log"))
        modal = h(
          "sheet",
          r("Что она меняла", "What it has changed"),
          log([
              ...done,
              [r("Включила раздел", "Turned a section on"), r("9 июня, 11:12", "June 9, 11:12 AM")],
              [r("Поручила дело другу", "Handed something to a friend"), r("8 июня, 19:02", "June 8, 7:02 PM")],
              [r("Изменила напоминание", "Changed a reminder"), r("8 июня, 18:55", "June 8, 6:55 PM")],
            ]) +
            note(r("Записи хранятся 90 дней.", "Records are kept for 90 days.")) +
            soft(r("Показать ещё", "Show more")),
          r("Закрыть", "Close"),
        );
      if (is("disconnect", "disconnectError"))
        modal = DS.dialog(
          r("Отключить «Claude»?", "Disconnect Claude?"),
          r(
            "Она сразу потеряет доступ. Всё, что она добавила, останется.",
            "It loses access at once. Everything it has added stays.",
          ),
          (is("disconnectError")
            ? bad(
                r(
                  "Не получилось отключить. Попробуйте ещё раз.",
                  "Couldn’t disconnect. Try again.",
                ),
              )
            : "") + btn(disconnect),
          ghost(cancel),
        );
    } else {
      const local = is("program");
      const summary = (title, text, ...buttons) =>
        h("summary.CircleAlert", title, text) + buttons.join("");
      const home = r("На главную", "Go to Today");
      body = is("wrong")
        ? summary(
            r("Подключить не получится", "Can’t be connected"),
            r(
              "Запрос неполный, устарел или пришёл от сервиса, которого я не знаю. Удалите LifeBase в своей нейросети и добавьте заново.",
              "The request is incomplete, too old, or comes from a service I don’t know. Remove LifeBase in your assistant and add it again.",
            ),
            btn(home),
          )
        : is("failed")
          ? summary(
              r("Не удалось проверить запрос", "Couldn’t check the request"),
              r(
                "Проверьте подключение и попробуйте ещё раз.",
                "Check your connection and try again.",
              ),
              btn(retry),
              ghost(home),
            )
          : '<div class="pf-ask"><h1>' +
            (local
              ? r(`Подключить «${program}»?`, `Connect ${program}?`)
              : r(`Подключить «${chat}»?`, `Connect ${chat}?`)) +
            "</h1>" +
            note(
              r(
                "Вы вошли как @mira_demo.",
                "You are signed in as @mira_demo.",
              ),
            ) +
            "</div>" +
            (is("replace")
              ? DS.notice(
                  r(
                    `Сейчас подключена «${former}». Она потеряет доступ: работает одна нейросеть.`,
                    `${former} is connected now. It loses access: one assistant works at a time.`,
                  ),
                )
              : "") +
            everything(!is("closed")) +
            note(asks) +
            note(closed) +
            note(
              local
                ? r(
                    "Подключиться просит программа на этом устройстве. Соглашайтесь, только если сами сейчас её подключаете.",
                    "A program on this device asks to connect. Agree only if you are connecting it yourself right now.",
                  )
                : r(
                    "После ответа вы вернётесь на chatgpt.com. Соглашайтесь, только если сами сейчас её подключаете.",
                    "After you answer, you go back to chatgpt.com. Agree only if you are connecting it yourself right now.",
                  ),
            ) +
            note(
              r(
                "Всё, что она прочитает, попадёт в её сервис. Отключить её можно в профиле.",
                "Whatever it reads goes to its service. You can disconnect it in your profile.",
              ),
            ) +
            (is("error")
              ? bad(
                  r(
                    "Ответ не отправлен. Попробуйте ещё раз.",
                    "Your answer wasn’t sent. Try again.",
                  ),
                )
              : "") +
            (is("pending")
              ? pending(r("Подключаем…", "Connecting…"))
              : btn(connect, "primary", offline || is("closed") ? "off" : "")) +
            btn(r("Не подключать", "Don’t connect"), "ghost", offline || is("pending") ? "off" : "");
    }
  }
  // Friends of the member: one list for every section. Adding happens in a sheet, so the page
  // stays short. A request can be answered here and on Today (H1.friends).
  if (g === "friends" && !root) {
    const j = (key, ...args) => h("journey." + key, ...args),
      to = (state) => "profile.html#PROFILE.friends" + (state && "." + state),
      go = (html, state) => html.replace("<button", '<button data-preview="' + to(state) + '"'),
      leo = r("Лев Орлов", "Leo Marsh"),
      lena = r("Лена Ким", "Lena Kim"),
      dima = r("Дима Серов", "Dima Shaw"),
      nina = r("Нина Рощина", "Nina Reeves"),
      owen = r("Олег Петров", "Owen Peters"),
      find = r("Найти", "Find"),
      ask = r("Добавить", "Add"),
      accept = r("Принять", "Accept"),
      decline = r("Отклонить", "Decline"),
      waits = r("Ждёт ответа", "Waiting"),
      back = r("Отозвать", "Take back"),
      remove = r("Убрать из друзей", "Remove friend"),
      addFriend = r("Добавить друга", "Add a friend"),
      inviting = r("Пригласить в LifeBase", "Invite to LifeBase"),
      yes = is("accepted"),
      gone = is("accepted", "declined"),
      wait = (name, nick, n, status = waits) => j("memberWaiting", name, nick, n, status, back);
    const people = (title, ...rows) => j("panel", head(title) + rows.join(""));
    body =
      (gone
        ? ""
        : people(
            r("Хотят дружить", "Friend requests"),
            j("memberAsks", leo, "@lev_o", 7, accept, decline, to("accepted"), to("declined")),
            is("several") ? j("memberAsks", nina, "@nina_r", 2, accept, decline, to(), to()) : "",
            is("several")
              ? j("memberAsks", r("Тимур Асанов", "Tim Asher"), "@timur_a", 9, accept, decline, to(), to())
              : "",
          )) +
      people(
        r("Мои друзья", "My friends"),
        j("memberFriend", dima, "@dima_s", 5, remove, to("remove")),
        yes ? j("memberFriend", leo, "@lev_o", 7, remove, to("remove")) : "",
        is("removed") ? "" : j("memberFriend", lena, "@lena_k", 4, remove, to("remove")),
        go(btn(addFriend, "primary", offline ? "off" : ""), "add"),
      ) +
      people(
        r("Ждут ответа", "Waiting for an answer"),
        wait(owen, "@oleg_petrov", 6, ""),
      );
    // Declined: the request is simply not there any more, and nobody says why.
    if (is("gone"))
      body = people(
        r("Мои друзья", "My friends"),
        j("memberFriend", dima, "@dima_s", 5, remove, to("remove")),
        j("memberFriend", lena, "@lena_k", 4, remove, to("remove")),
        go(btn(addFriend), "add"),
      );
    // Nothing is sent without a network, so the buttons of the rows rest too.
    if (offline)
      body = body.replace(/<button(?=[^>]*(?:accept|decline|remove|revoke)\d)/g, "<button disabled");
    const said = {
      accepted: r("Теперь вы друзья", "You’re friends now"),
      declined: r("Запрос отклонён", "Request declined"),
      removed: r("Больше не в друзьях", "No longer friends"),
    }[s];
    if (said) body += DS.toast(said);
    if (is("error"))
      body += DS.toast(
        r("Не получилось. Проверьте сеть.", "That didn’t work. Check your connection."),
        { glyph: "CircleAlert" },
      );
    if (is("empty"))
      body =
        h(
          "summary.Friends",
          r("Друзей пока нет", "No friends yet"),
          r(
            "Добавьте тех, с кем ведёте списки и дела вместе.",
            "Add the people you share lists and plans with.",
          ),
        ) + go(btn(addFriend), "add");
    if (is("loading")) body = m("skeleton");
    if (is("failed"))
      body =
        h(
          "summary.CircleAlert",
          r("Друзья не загрузились", "Couldn’t load friends"),
          r(
            "Проверьте подключение и попробуйте ещё раз.",
            "Check your connection and try again.",
          ),
        ) + btn(retry);
    if (is("remove"))
      modal = dialog(
        r("Убрать из друзей?", "Remove this friend?"),
        r(
          "Лена Ким, @lena_k. Вы пропадёте из друзей друг у друга. Общие списки останутся.",
          "Lena Kim, @lena_k. You will disappear from each other’s friends. Shared lists stay.",
        ),
        r("Убрать", "Remove"),
      );

    // Whom to ask: people the member knows already and anybody by the exact username.
    const known = (sent = false) =>
      people(
        r("Вы знакомы", "People you know"),
        p(
          r(
            "Вы ведёте вместе список или дом, или один из вас пригласил другого в LifeBase.",
            "You keep a list or a home together, or one of you invited the other to LifeBase.",
          ),
        ),
        sent
          ? wait(nina, "@nina_r", 2)
          : go(j("memberInvite", nina, "@nina_r", 2, ask), "asked"),
      );
    const adding = (typed = "", result = "", wrong = "") =>
      (modal = h(
        "sheet",
        addFriend,
        field("nickname", r("Никнейм", "Username"), typed && "@" + typed, !!wrong) +
          (wrong
            ? bad(wrong)
            : p(r("Введите никнейм целиком.", "Enter the full username."))) +
          go(btn(find, "soft"), "found") +
          result +
          (typed ? "" : known(is("asked"))) +
          (is("asked") ? DS.toast(r("Запрос отправлен", "Request sent")) : ""),
        r("Закрыть", "Close"),
      ));
    const mira = "mira_demo";
    if (is("add", "asked")) adding();
    if (is("found"))
      adding("oleg_petrov", go(j("memberInvite", owen, "@oleg_petrov", 6, ask), "asked"));
    if (is("mutual"))
      adding(
        "lev_o",
        p(
          r("Этот человек уже отправил вам запрос.", "This person has already asked you.")
        ) + j("memberAsks", leo, "@lev_o", 7, accept, decline, to("accepted"), to("declined")),
      );
    if (is("already"))
      adding(
        "lena_k",
        j("member", lena, "@lena_k", 4, r("Уже в друзьях", "Already friends")),
      );
    if (is("self"))
      adding(mira, "", r("Это ваш никнейм.", "This is your own username."));
    if (is("nobody"))
      adding(
        "oleg_petrof",
        p(
          r(
            "Человека ещё нет в LifeBase? Отправьте ему приглашение.",
            "Not in LifeBase yet? Send them an invitation.",
          )
        ) + btn(inviting, "soft").replace("<button", '<button data-preview="profile.html#P11"'),
        r(
          "Никого с таким никнеймом. Проверьте каждую букву.",
          "Nobody has this username. Check every letter.",
        ),
      );
    if (is("often"))
      adding(
        "oleg_petrov",
        "",
        r(
          "Слишком много попыток. Подождите немного и попробуйте снова.",
          "Too many attempts. Wait a moment and try again.",
        ),
      );
    if (is("limit", "again"))
      adding(
        "oleg_petrov",
        j("memberInvite", owen, "@oleg_petrov", 6, ask) +
          DS.toast(
            is("limit")
              ? r(
                  "У вас уже столько друзей и запросов, сколько можно. Уберите кого-нибудь, чтобы добавить нового.",
                  "You have as many friends and requests as allowed. Remove one to add another.",
                )
              : r(
                  "Вы уже приглашали этого человека несколько раз. Попробуйте через несколько дней.",
                  "You have already invited this person several times. Try again in a few days.",
                ),
            { glyph: "CircleAlert" },
          ),
      );

    // Not on the website yet: the steps after this one (15.5, 15.6) choose a person with it.
    if (is("pick", "pickNone"))
      modal = h(
        "sheet",
        r("Кому поручить", "Who does it"),
        is("pick")
          ? m(
              "group",
              DS.choice("pick0", r("Мне", "Me"), false) +
                DS.choice("pick1", dima, false, "@dima_s") +
                DS.choice("pick2", lena, true, "@lena_k"),
            ) + go(ghost(addFriend), "add")
          : DS.choice("pick0", r("Мне", "Me"), true) +
              p(
                r(
                  "Поручить можно другу. Друзей пока нет.",
                  "You can hand this to a friend. You have none yet.",
                ),
              ) +
              go(soft(addFriend), "add"),
        r("Закрыть", "Close"),
      );
  }
  const title = root ? titles.data : titles[g];
  // Save sits in the bar and appears with the first change.
  let tools = "";
  if (is("saving") || (g === "avatar" && is("upload")))
    tools = h("save.busy", r("Сохраняем…", "Saving…"));
  else if (
    g === "data" &&
    is("invalid", "nick", "format", "taken", "reserved")
  )
    tools = h("save.off", save);
  else if (
    (g === "data" && is("name", "free", "confirm", "leave", "error")) ||
    (g === "avatar" && is("choose", "crop", "discard"))
  )
    tools = h("save.ready", save, "", is("name", "choose"));
  const alone = g === "connect";
  main.classList.toggle("pf-alone", alone);
  document.body.classList.toggle("entry", alone);
  if (alone) {
    document.querySelector("#rail").remove();
    main.innerHTML =
      "<header>" +
      DS.brand() +
      "</header>" +
      (offline ? warning : "") +
      '<div class="pf-layout"><div class="stack">' +
      body +
      "</div></div>";
  } else main.innerHTML =
    DS.bar({
      tools,
      title:
        matchMedia("(max-width: 759px)").matches && !root ? titles[g] : titles.root,
      back: root ? "H1" : "PROFILE.root",
      words: [r("Назад", "Back")],
      me: false,
      offline: offline ? warning : "",
    }) +
    '<div class="pf-layout">' +
    '<div class="stack ' +
    (root ? "" : "desktop") +
    '">' +
    menu +
    '</div><div class="stack ' +
    (root ? "desktop" : g === "about" ? "pf-about" : "") +
    '">' +
    (body ? '<h1 class="desktop">' + title + "</h1>" + body : "") +
    "</div></div>" +
    (is("sent")
      ? DS.toast(r("Спасибо, сообщение отправлено", "Thank you, your message is sent"))
      : "") +
    modal;
  const d = document.querySelector("dialog");
  if (d) {
    d.showModal();
    d.querySelector("h1").focus();
  }
  main
    .querySelectorAll("[data-ds]")
    .forEach(
      (el, i) => (el.dataset.element = id + "." + el.dataset.ds + "." + i),
    );
  if (q.has("pick")) {
    const script = document.createElement("script");
    script.src = "../select.js";
    document.body.append(script);
  }
})();
