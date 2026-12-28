groupOf(18, "SHARE.list", "W2", (p) => {
  const name = "Кино по пятницам|Friday movie night";
  const settings = "Настройки списка|Watchlist settings";
  const lists = {
    base: "W1",
    title: "Киносписки|Watchlists",
    previous: "",
    render: () => DS.watchlists(en),
  };
  const members = (owner) => {
    const menu = owner ? "SHARE.people" : "",
      more = t("Действия|Actions");
    return panel(
      heading("Участники · 3|Members · 3"),
      j("member", t("Вы|You"), "@mira_demo", 3, owner ? t("Владелец|Owner") : ""),
      j(
        "member",
        t("Лена|Lena"),
        "@lena_k",
        4,
        owner ? "" : t("Владелец|Owner"),
        menu,
        more,
      ),
      j("member", t("Дима|Dima"), "@dima_s", 5, "", menu, more),
    );
  };
  const form = (value) =>
      field("Название|Name", value) +
      members(true) +
      task(
        "Пригласить|Invite",
        "Знакомых или по ссылке|People you know or by link",
        "SHARE.invite",
        "UserRound",
      ) +
      task("Метки|Labels", "2", "SHARE.labels", "Tag") +
      task(
        "Новый список|New watchlist",
        "Ещё один, рядом с этим|One more next to this one",
        "SHARE.list.new",
        "Plus",
      ) +
      actions(
        alt("Выйти из списка|Leave watchlist", "SHARE.leave"),
        del("Удалить список|Delete watchlist", "SHARE.list.delete"),
      );
  const renamed = "Кино по субботам|Saturday movie night";
  const save = { save: "SHARE.list.saving", leave: "SHARE.list.leave" };
  p("", settings, () => form(name));
  p("edit", settings, () => form(renamed), "W2", save);
  p("saving", settings, () => form(renamed), "SHARE.list", { saved: "W2" });
  p("leave", settings, () =>
    leaving(
      "SHARE.list.edit",
      "Новое название — «Кино по субботам».|The new name is Saturday movie night.",
      "SHARE.list.saving",
      "W2",
    ),
  );
  p(
    "error",
    settings,
    () =>
      h(
        "text.error",
        t(
          "Не сохранено. Проверьте подключение.|Not saved. Check your connection.",
        ),
      ) + form(renamed),
    "W2",
    { ...save, failed: true },
  );
  p(
    "member",
    settings,
    () =>
      panel(row("Название|Name", name)) +
      members(false) +
      task("Метки|Labels", "2", "SHARE.labels", "Tag") +
      task(
        "Новый список|New watchlist",
        "Ещё один, рядом с этим|One more next to this one",
        "SHARE.list.new",
        "Plus",
      ) +
      alt("Выйти из списка|Leave watchlist", "SHARE.leave"),
  );
  p(
    "new",
    "Новый список|New watchlist",
    () =>
      sheet(
        lists,
        "Новый список|New watchlist",
        field("Название|Name", name),
        go("Создать|Create", "W2.empty"),
        ghost("Отмена|Cancel", "W1"),
      ),
    "W1",
  );
  p(
    "limit",
    "Лимит списков|List limit",
    () =>
      sheet(
        lists,
        "Новый список|New watchlist",
        field(
          "Название|Name",
          name,
          "Достигнут лимит списков. Удалите ненужный, чтобы создать новый.|List limit reached. Delete one to create another.",
        ),
        ghost("Закрыть|Close", "W1"),
      ),
    "W1",
  );
  p("delete", "Удаление списка|Delete watchlist", () =>
    confirmAction(
      "Удалить список?|Delete watchlist?",
      "42 записи, метки и оценки исчезнут у всех.|All members will lose 42 titles, labels and ratings.",
      "Удалить|Delete",
      "W1",
      "SHARE.list",
    ),
  );
});
groupOf(18, "SHARE.people", "SHARE.list", (p) => {
  p("", "Действия с участником|Member actions", () =>
    sheet(
      "SHARE.list",
      "Лена · @lena_k|Lena · @lena_k",
      alt("Передать права|Transfer ownership", "SHARE.people.owner"),
      del("Исключить из списка|Remove from watchlist", "SHARE.people.remove"),
      ghost("Отмена|Cancel", "SHARE.list"),
    ),
  );
  p("owner", "Передача прав|Transfer ownership", () =>
    confirmAction(
      "Передать права?|Transfer ownership?",
      "@lena_k сможет удалить список. Вы останетесь участником.|@lena_k can delete the list. You stay as a member.",
      "Передать|Transfer",
      "SHARE.list.member",
      "SHARE.list",
      "main",
    ),
  );
  p("remove", "Исключение|Remove member", () =>
    confirmAction(
      "Исключить @lena_k?|Remove @lena_k?",
      "Доступ и оценки участника будут удалены.|This removes their access and ratings.",
      "Исключить|Remove",
      "SHARE.list",
      "SHARE.list",
    ),
  );
});
groupOf(18, "SHARE.invite", "SHARE.list", (p) => {
  const until = "До 21 июня, 18:00|Until June 21, 18:00",
    title = "Пригласить|Invite";
  const invite = (name, nick, image, to) =>
    j("memberInvite", t(name), nick, image, t("Пригласить|Invite")).replace(
      "<button",
      '<button data-jump="' + to + '"',
    );
  const waiting = (name, nick, image, to = "SHARE.invite") =>
    j(
      "memberWaiting",
      t(name),
      nick,
      image,
      t("Ждёт ответа|Waiting"),
      t("Отозвать|Revoke"),
    ).replace("<button", '<button data-jump="' + to + '"');
  // People the owner shares a list with or brought to LifeBase, minus the members.
  const known = (sent = false) =>
    panel(
      heading("Знакомые|People you know"),
      note(
        "Ваши друзья, люди из общих списков и те, кто пришёл в LifeBase по вашему приглашению.|Your friends, people from shared lists and those who joined LifeBase by your invitation.",
      ),
      sent
        ? waiting("Лев|Leo", "@lev_o", 7)
        : invite("Лев|Leo", "@lev_o", 7, "SHARE.invite.sent"),
      invite("Нина|Nina", "@nina_r", 2, "SHARE.invite.sent"),
      waiting("Олег|Owen", "@oleg_p", 6),
    );
  const nobodyKnown = () =>
    panel(
      heading("Знакомые|People you know"),
      note(
        "Здесь появятся друзья, люди из общих списков и те, кто придёт в LifeBase по вашему приглашению.|Friends, people from shared lists and those who join LifeBase by your invitation will appear here.",
      ),
    );
  // Only the exact username finds a person, without suggestions.
  const search = (value = "", error = "", ...found) =>
    panel(
      heading("По никнейму|By username"),
      field("Никнейм|Username", value, error),
      error
        ? ""
        : note("Введите никнейм целиком.|Enter the full username."),
      alt("Найти|Find", "SHARE.invite.found"),
      ...found,
    );
  const byLink = (active = false, limit = false) =>
    panel(
      heading("По ссылке|By link"),
      note(
        "К списку присоединится один человек. Подойдёт и тому, кого ещё нет в LifeBase.|One person can join. It also works for someone new to LifeBase.",
      ),
      limit
        ? notice(
            "Сейчас открыто 20 приглашений, больше нельзя. Отзовите ненужное, чтобы пригласить ещё.|20 invitations are open, the most allowed. Revoke one to invite more people.",
          )
        : alt("Создать ссылку|Create link", "SHARE.invite.link"),
      active
        ? h(
            "member.group",
            jump(
              h("member.exit", t("Отозвать|Revoke"), "X", t(until)),
              "SHARE.invite.revoke",
            ),
          )
        : "",
    );
  const nick = "@oleg_petrov",
    typed = "oleg_petrov",
    owen = "Олег Петров|Owen Peters";
  p("", title, () => known() + search() + byLink(true));
  p("sent", title, () =>
    known(true) +
    search() +
    byLink(true) +
    toast("Приглашение отправлено|Invitation sent"),
  );
  p("found", title, () =>
    known() +
    search(typed, "", invite(owen, nick, 6, "SHARE.invite.waiting")) +
    byLink(true),
  );
  p("waiting", title, () =>
    known() + search("", "", waiting(owen, nick, 6)) + byLink(true),
  );
  p("nobody", title, () =>
    known() +
    search(
      "oleg_petrof",
      "Никого с таким никнеймом. Проверьте каждую букву.|Nobody has this username. Check every letter.",
    ) +
    byLink(true),
  );
  p("already", title, () =>
    known() +
    search(
      "lena_k",
      "",
      j("member", t("Лена|Lena"), "@lena_k", 4, t("Уже в списке|Already a member")),
    ) +
    byLink(true),
  );
  p("empty", title, () =>
    nobodyKnown() + search() + byLink(),
  );
  p("limit", title, () =>
    known() + search() + byLink(true, true),
  );
  // The server keeps only a hash of the link, so it is shown once: right after creation.
  p("link", "Новая ссылка|New link", () =>
    sheet(
      "SHARE.invite",
      "Ссылка готова|Link ready",
      h("member.qr"),
      note(until),
      h(
        "member.copy",
        t("Ссылка|Link"),
        "https://example.test/i/demo",
        t("Копировать ссылку|Copy link"),
      ),
      note(
        "Сохраните ссылку: позже её нельзя будет открыть.|Save the link: you can’t open it later.",
      ),
      go("Поделиться|Share", "SHARE.invite"),
      alt("Сохранить QR-код|Save QR code", "SHARE.invite.link"),
      ghost("Готово|Done", "SHARE.invite"),
    ),
  );
  p("revoke", "Отзыв ссылки|Revoke link", () =>
    confirmAction(
      "Отозвать ссылку?|Revoke link?",
      "По ней больше нельзя будет войти.|It will no longer grant access.",
      "Отозвать|Revoke",
      "SHARE.invite",
      "SHARE.invite",
    ),
  );
});
groupOf(18, "SHARE.labels", "SHARE.list", (p) => {
  const label = (name, count, colour) =>
    jump(j("label", t(name), t(count), colour), "SHARE.labels.edit");
  p(
    "",
    "Метки|Labels",
    () =>
      label("На вечер|Movie night", "7 записей|7 titles", "red") +
      label("С семьёй|Family", "4 записи|4 titles", "teal") +
      go("Добавить метку|Add label", "SHARE.labels.new"),
  );
  for (const edit of [false, true]) {
    const title = edit ? "Изменить метку|Edit label" : "Новая метка|New label";
    p(edit ? "edit" : "new", title, () =>
      over(
        "SHARE.labels",
        h(
          "sheet",
          t(title),
          field("Название|Name", edit ? "На вечер|Movie night" : "") +
            j("palette") +
            go("Сохранить|Save", "SHARE.labels") +
            (edit ? del("Удалить|Delete", "SHARE.labels.delete") : ""),
          t("Закрыть|Close"),
        ),
      ),
    );
  }
  p("delete", "Удалить метку|Delete label", () =>
    confirmAction(
      "Удалить метку?|Delete label?",
      "Метка исчезнет у 7 фильмов. Сами фильмы останутся.|Removes the label from 7 titles. Titles stay.",
      "Удалить|Delete",
      "SHARE.labels",
      "SHARE.labels",
    ),
  );
});
groupOf(18, "SHARE.leave", "SHARE.list", (p) => {
  for (const [suffix, detail] of [
    ["", "Ваши оценки исчезнут.|Your ratings will be removed."],
    [
      "owner",
      "Права перейдут к @lena_k как первому участнику.|@lena_k joined first and will become owner.",
    ],
    [
      "last",
      "Вы последний участник. Список будет удалён навсегда.|You are the last member. The list will be permanently deleted.",
    ],
  ])
    p(suffix, "Выход из списка|Leave watchlist", () =>
      confirmAction(
        "Выйти из списка?|Leave watchlist?",
        detail,
        suffix === "last" ? "Выйти и удалить|Leave and delete" : "Выйти|Leave",
        "W1",
        suffix ? "SHARE.list" : "SHARE.list.member",
      ),
    );
});
