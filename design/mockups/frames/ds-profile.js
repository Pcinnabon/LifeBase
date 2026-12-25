(() => {
  const h = DS.home;
  function add(key, title, view) {
    library["member." + key] = [
      6,
      title,
      (...args) =>
        view(...args).replace(/^<(\w+)/, '<$1 data-ds="member.' + key + '"'),
    ];
  }
  const img = (n) =>
    '<img alt="" src="' +
    (n
      ? "../../../web/public/avatars/avatar_" +
        String(n).padStart(2, "0") +
        ".svg"
      : "../poster.svg") +
    '">';
  add(
    "identity",
    "Карточка профиля",
    (name = "Мира Соколова", nick = "mira_demo", n = 3, avatar = "Аватар") =>
      '<div class="pf-card"><button aria-label="' +
      avatar +
      '">' +
      img(n) +
      '</button><button><span>' +
      name +
      "<small>@" +
      nick +
      "</small></span>" +
      art.ChevronRight +
      "</button></div>",
  );
  add(
    "picker",
    "Выбор часового пояса",
    (
      title = "Часовой пояс",
      content = DS.field("city", "Город", 100),
      close = DS.button("cancel", "Отмена", "ghost"),
    ) =>
      DS.dialog(
        title,
        "",
        '<div class="pf-picker">' + content + "</div>",
        close,
      )
        .replace(' data-ds="dialog"', "")
        .replace("<p></p>", "")
        .replace(
          "<dialog",
          "<dialog" +
            (location.pathname.endsWith("components.html") ? " open" : ""),
        )
        .replace(" autofocus", ""),
  );
  for (const state of [
    "row",
    "current",
    "exit",
    "danger",
    "expand",
    "collapse",
    "zone",
    "editAvatar",
  ]) {
    add(
      state,
      "Строка · " + state,
      (label = "Настройки", icon = "Settings", value = "") =>
        '<button class="pf-row pf-' +
        state +
        '">' +
        art[icon] +
        "<span>" +
        label +
        "</span>" +
        (value ? "<small>" + value + "</small>" : "") +
        (["exit", "zone"].includes(state)
          ? ""
          : art[
              state === "expand"
                ? "ChevronDown"
                : state === "collapse"
                  ? "ChevronUp"
                  : "ChevronRight"
            ]) +
        "</button>",
    );
  }
  add(
    "readonly",
    "Неизменяемое поле",
    (label = "Email", v = "mira@example.test") =>
      '<label class="pf-read">' +
      label +
      '<input disabled value="' +
      v +
      '"></label>',
  );
  add(
    "preview",
    "Предпросмотр",
    (n = 3) => '<div class="pf-preview">' + img(n) + "</div>",
  );
  for (const on of [false, true])
    add(
      on ? "selected" : "choice",
      "Аватар · " + (on ? "выбран" : "доступен"),
      (n = 2) =>
        '<button class="pf-choice" aria-label="' +
        n +
        '" aria-pressed="' +
        on +
        '">' +
        img(n) +
        (on ? art.Check : "") +
        "</button>",
    );
  add(
    "crop",
    "Кадрирование",
    (zoom = "Масштаб") =>
      '<div class="pf-crop"><div>' +
      img(0) +
      '</div><input type="range" aria-label="' +
      zoom +
      '" value="40" disabled></div>',
  );
  add(
    "qr",
    "QR · приглашение",
    () => '<div class="pf-qr"><img src="invite.svg" alt="QR"></div>',
  );
  add(
    "group",
    "Группа строк",
    (body = h("member.row")) => '<div class="pf-group">' + body + "</div>",
  );
  add(
    "heading",
    "Подзаголовок",
    (t = "Язык") => '<h2 class="pf-heading">' + t + "</h2>",
  );
  add(
    "accepted",
    "Регистрация",
    (name = "Лев", date = "12 мая") =>
      '<div class="pf-accepted">' +
      img(7) +
      "<span>" +
      name +
      "</span><p>" +
      date +
      "</p></div>",
  );

  for (const state of ["disabled", "ready", "busy"])
    add(
      "delete." + state,
      "Удаление · " + state,
      (t = "Удалить аккаунт") =>
        '<button class="pf-delete" ' +
        (state === "ready" ? "" : "disabled") +
        ' aria-busy="' +
        (state === "busy") +
        '">' +
        t +
        "</button>",
    );
  add(
    "copy",
    "Копирование ссылки",
    (
      label = "Ссылка",
      link = "https://example.test/i/demo",
      action = "Копировать",
    ) =>
      '<button class="pf-copy" aria-label="' +
      action +
      '"><span><small>' +
      label +
      "</small>" +
      link +
      '</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3V15H5"/></svg></button>',
  );
  add(
    "versions",
    "Версии",
    (t = "v1.2.0") => '<p class="pf-versions">' + t + "</p>",
  );
  add(
    "release",
    "История версий",
    (t = "Что нового") =>
      '<a class="pf-row pf-release" href="https://github.com/Pcinnabon/LifeBase/releases" target="_blank" rel="noopener">' +
      art.Star +
      "<span>" +
      t +
      "</span>" +
      art.External +
      "</a>",
  );
  add(
    "area",
    "Поле в несколько строк",
    (
      label = "Что случилось",
      text = "Отметил подход, вышел из тренировки и вернулся. Отметки нет.",
      invalid = false,
    ) =>
      '<label class="pf-area">' +
      label +
      '<textarea readonly rows="4" aria-invalid="' +
      invalid +
      '">' +
      text +
      "</textarea></label>",
  );
  add(
    "photo",
    "Приложенное фото",
    (n = 1, remove = "Убрать фото") =>
      '<figure class="pf-photo"><img alt="" src="feedback-' +
      n +
      '.svg"><button aria-label="' +
      remove +
      '">' +
      art.X +
      "</button></figure>",
  );
  add(
    "addPhoto",
    "Ещё одно фото",
    (label = "Добавить фото", state = "") =>
      '<button class="pf-add" aria-label="' +
      label +
      '" ' +
      state +
      ">" +
      art.ImagePlus +
      "</button>",
  );
  add(
    "firstPhoto",
    "Первое фото",
    (label = "Добавить фото", state = "") =>
      '<button class="pf-first soft" ' + state + ">" + art.ImagePlus + label + "</button>",
  );
  add(
    "photos",
    "Ряд фото",
    (body = h("member.photo") + h("member.photo", 2) + h("member.addPhoto")) =>
      '<div class="pf-photos">' + body + "</div>",
  );
  add(
    "skeleton",
    "Загрузка профиля",
    () =>
      '<div class="ds-skeleton" aria-busy="true"><div><i></i><b></b></div><b></b><b></b><b></b></div>',
  );
  add(
    "save",
    "Сохранение при уходе",
    (
      title = "Сохранить изменения?",
      msg = "Имя изменено.",
      save = "Сохранить",
      discard = "Не сохранять",
    ) =>
      DS.dialog(
        title,
        msg,
        DS.button("save", save, "primary"),
        DS.button("discard", discard, "ghost", "", "bad"),
      )
        .replace(' data-ds="dialog"', "")
        .replace(
          "<dialog",
          location.pathname.endsWith("components.html")
            ? "<dialog open"
            : "<dialog",
        ),
  );
})();
