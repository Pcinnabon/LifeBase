groupOf(18, "SHARE.list", "W2", (p) => {
  const name = "Кино по пятницам|Friday movie night";
  p(
    "",
    "Настройки списка|Watchlist settings",
    () =>
      field("Название|Name", name) +
      go("Сохранить|Save", "W2") +
      task("Участники|Members", "3", "SHARE.people") +
      task("Пригласить|Invite", "По ссылке|By link", "SHARE.invite") +
      task("Метки|Labels", "2", "SHARE.labels") +
      actions(
        alt("Выйти из списка|Leave watchlist", "SHARE.leave"),
        del("Удалить список|Delete watchlist", "SHARE.list.delete"),
      ),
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
        row("Вы|You", "Участник|Member"),
      ) +
      note("Можно менять записи и метки.|You can edit entries and labels.") +
      alt("Выйти|Leave", "SHARE.leave"),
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
groupOf(18, "SHARE.invite", "SHARE.people", (p) => {
  p(
    "",
    "Приглашение|Invitation",
    () =>
      summary(
        "1 приглашение|1 invitation",
        "Кино по пятницам|Friday movie night",
        "Одноразовая ссылка до 15 июня.|Single use until June 15.",
      ) +
      jump(
        h(
          "member.copy",
          t("Ссылка|Link"),
          "https://example.test/i/demo",
          t("Копировать|Copy"),
        ),
        "SHARE.invite.copied",
      ) +
      actions(
        go("Создать ссылку|Create link", "SHARE.invite.copied"),
        alt("Отозвать|Revoke", "SHARE.invite.revoke"),
      ),
  );
  p(
    "copied",
    "Приглашение|Invitation",
    () =>
      toast("Ссылка скопирована|Link copied") +
      h(
        "member.copy",
        t("Ссылка|Link"),
        "https://example.test/i/demo",
        t("Копировать|Copy"),
      ) +
      go("Готово|Done", "SHARE.people"),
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
      summary(
        "Нет активных ссылок|No active links",
        "Кино по пятницам|Friday movie night",
        "Создайте новую для следующего участника.|Create one for the next member.",
      ) +
      go("Создать ссылку|Create link", "SHARE.invite"),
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
        "Ссылка недействительна|Invalid link",
        "LifeBase",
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
      task("На вечер|Movie night", "7", "SHARE.labels.edit") +
      task("С семьёй|Family", "4", "SHARE.labels.edit") +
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
      ) + j("palette"),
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
        "SHARE.list",
      ),
    );
});
