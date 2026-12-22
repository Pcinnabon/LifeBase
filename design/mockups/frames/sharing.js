groupOf(18, "SHARE.list", "W2", (p) => {
  const name = "Кино по пятницам|Friday movie night";
  p(
    "",
    "Настройки списка|Watchlist settings",
    () =>
      field("Название|Name", name) +
      go("Сохранить|Save", "W2") +
      task("Участники|Members", "3", "SHARE.people", "UsersRound") +
      task("Пригласить|Invite", "По ссылке|By link", "SHARE.invite", "Link") +
      task("Метки|Labels", "2", "SHARE.labels", "Tag") +
      actions(
        alt("Выйти из списка|Leave watchlist", "SHARE.leave"),
        del("Удалить список|Delete watchlist", "SHARE.list.delete"),
      ),
  );
  p(
    "member",
    "Настройки списка|Watchlist settings",
    () =>
      panel(row("Название|Name", name), row("Владелец|Owner", "@lena_k")) +
      task("Участники|Members", "3", "SHARE.people.member", "UsersRound") +
      task("Метки|Labels", "2", "SHARE.labels", "Tag") +
      alt("Выйти из списка|Leave watchlist", "SHARE.leave"),
  );
  p(
    "new",
    "Новый киносписок|New watchlist",
    () => field("Название|Name", name) + go("Создать|Create", "W2.empty"),
    "W1",
  );
  p(
    "delete",
    "Удаление списка|Delete watchlist",
    () =>
      confirmAction(
        "Удалить список?|Delete watchlist?",
        "42 записи, метки и оценки исчезнут у всех.|All members will lose 42 titles, labels and ratings.",
        "Удалить|Delete",
        "W1",
        "SHARE.list",
      ),
    "SHARE.list",
  );
  p(
    "limit",
    "Новый киносписок|New watchlist",
    () =>
      summary(
        "Достигнут лимит|Limit reached",
        name,
        "Нельзя создать ещё один список.|You cannot create another watchlist.",
        "CircleAlert",
      ) + go("Все списки|All lists", "W1"),
    "W1",
  );
});
groupOf(18, "SHARE.people", "SHARE.list", (p) => {
  p(
    "",
    "Участники|Members",
    () =>
      panel(
        row("Вы|You", "Владелец|Owner"),
        row("@lena_k", "Участник|Member"),
        row("@dima_s", "Участник|Member"),
      ) +
      actions(
        go("Пригласить|Invite", "SHARE.invite"),
        alt("Передать права|Transfer ownership", "SHARE.people.owner"),
        alt("Исключить участника|Remove member", "SHARE.people.remove"),
      ),
  );
  p(
    "member",
    "Участники|Members",
    () =>
      panel(
        row("@lena_k", "Владелец|Owner"),
        row("@dima_s", "Участник|Member"),
        row("Вы|You", "Участник|Member"),
      ) +
      note("Можно менять записи и метки.|You can edit entries and labels.") +
      alt("Выйти|Leave", "SHARE.leave"),
    "SHARE.list.member",
  );
  p(
    "owner",
    "Передача прав|Transfer ownership",
    () =>
      confirmAction(
        "Передать права?|Transfer ownership?",
        "@lena_k сможет удалить список. Вы останетесь участником.|@lena_k can delete the list. You stay as a member.",
        "Передать|Transfer",
        "SHARE.people.member",
        "SHARE.people",
      ),
    "SHARE.people",
  );
  p(
    "remove",
    "Исключение|Remove member",
    () =>
      confirmAction(
        "Исключить @dima_s?|Remove @dima_s?",
        "Доступ и оценки участника будут удалены.|This removes their access and ratings.",
        "Исключить|Remove",
        "SHARE.people",
        "SHARE.people",
      ),
    "SHARE.people",
  );
});
groupOf(18, "SHARE.invite", "SHARE.list", (p) => {
  const until = "До 21 июня, 18:00|Until June 21, 18:00";
  const intro = () =>
    note(
      "По одноразовой ссылке к списку присоединится один человек.|One person can join the watchlist with this link.",
    ) + go("Создать ссылку|Create link", "SHARE.invite.link");
  // The server keeps only a hash of the link, so it is shown once: right after creation.
  const link = () =>
    h("member.qr") +
    note(until) +
    jump(
      h(
        "member.copy",
        t("Ссылка|Link"),
        "https://example.test/i/demo",
        t("Копировать ссылку|Copy link"),
      ),
      "SHARE.invite.copied",
    ) +
    note(
      "Сохраните ссылку: позже её нельзя будет открыть.|Save the link: you can’t open it later.",
    ) +
    actions(
      go("Поделиться|Share", "SHARE.invite.copied"),
      alt("Готово|Done", "SHARE.invite"),
    );
  p(
    "",
    "Приглашение|Invitation",
    () =>
      intro() +
      h("member.heading", t("Активные|Active")) +
      h(
        "member.group",
        jump(
          h("member.exit", t("Отозвать|Revoke"), "X", t(until)),
          "SHARE.invite.revoke",
        ),
      ),
  );
  p("link", "Приглашение|Invitation", link, "SHARE.invite");
  p(
    "copied",
    "Приглашение|Invitation",
    () => toast("Ссылка скопирована|Link copied") + link(),
    "SHARE.invite",
  );
  p(
    "revoke",
    "Отзыв ссылки|Revoke link",
    () =>
      confirmAction(
        "Отозвать ссылку?|Revoke link?",
        "По ней больше нельзя будет войти.|It will no longer grant access.",
        "Отозвать|Revoke",
        "SHARE.invite.revoked",
        "SHARE.invite",
      ),
    "SHARE.invite",
  );
  p(
    "revoked",
    "Приглашение|Invitation",
    () =>
      toast("Ссылка отозвана|Link revoked") +
      intro() +
      h("member.heading", t("Активные|Active")) +
      note("Нет активных ссылок|No active links"),
  );
  p(
    "accept",
    "Приглашение|Invitation",
    () =>
      summary(
        "Кино по пятницам|Friday movie night",
        "@lena_k",
        "Участники увидят имя, никнейм, аватар и оценки.|Members see your name, username, avatar and ratings.",
      ) +
      actions(
        go("Присоединиться|Join", "W2.multiple"),
        alt("Не сейчас|Not now", "H1"),
      ),
    "A4",
  );
  p(
    "expired",
    "Приглашение|Invitation",
    () =>
      summary(
        "Ссылка не работает|Link doesn’t work",
        "",
        "Попросите владельца прислать новую.|Ask the owner for a new link.",
        "CircleAlert",
      ) + go("На главную|Home", "H1"),
    "A4",
  );
});
groupOf(18, "SHARE.labels", "SHARE.list", (p) => {
  p(
    "",
    "Метки|Labels",
    () =>
      jump(
        j("label", t("На вечер|Movie night"), t("7 записей|7 titles"), "red"),
        "SHARE.labels.edit",
      ) +
      jump(
        j("label", t("С семьёй|Family"), t("4 записи|4 titles"), "teal"),
        "SHARE.labels.edit",
      ) +
      go("Добавить метку|Add label", "SHARE.labels.new"),
  );
  for (const edit of [false, true])
    p(
      edit ? "edit" : "new",
      edit ? "Изменить метку|Edit label" : "Новая метка|New label",
      () =>
        field("Название|Name", edit ? "На вечер|Movie night" : "") +
        j("palette") +
        actions(
          go("Сохранить|Save", "SHARE.labels"),
          edit
            ? del("Удалить|Delete", "SHARE.labels.delete")
            : alt("Отмена|Cancel", "SHARE.labels"),
        ),
      "SHARE.labels",
    );
  p(
    "duplicate",
    "Новая метка|New label",
    () =>
      field(
        "Название|Name",
        "На вечер|Movie night",
        "Такая метка уже есть|Label already exists",
      ) +
      j("palette") +
      actions(
        go("Сохранить|Save", "SHARE.labels.duplicate"),
        alt("Отмена|Cancel", "SHARE.labels"),
      ),
    "SHARE.labels",
  );
  p(
    "delete",
    "Удалить метку|Delete label",
    () =>
      confirmAction(
        "Удалить метку?|Delete label?",
        "Метка исчезнет у 7 фильмов. Сами фильмы останутся.|Removes the label from 7 titles. Titles stay.",
        "Удалить|Delete",
        "SHARE.labels",
        "SHARE.labels.edit",
      ),
    "SHARE.labels.edit",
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
