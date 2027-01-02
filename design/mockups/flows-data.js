// Each row starts with the parent screen, followed by a branch caption and its path.
const groups = {};
let group;
function section(name, icon) {
  group = groups[name] = { icon, flows: [] };
}
function flow(key, title, path, ...branches) {
  const nodes = [];
  function add(path, parent, caption) {
    for (const id of path.split(" ")) {
      const node = { id, parent, caption, children: [] };
      nodes.push(node);
      parent?.children.push(node);
      parent = node;
      caption = "";
    }
  }
  add(path);
  for (const branch of branches) {
    const [from, caption, path] = branch.split("|");
    const parent = nodes.find((n) => n.id === from);
    if (!parent) throw Error(branch);
    add(path, parent, caption);
  }
  group.flows.push({ key, title, nodes });
}
section("Авторизация", "key");
flow(
  "opening",
  "Открыть сайт",
  "A1.opening H1",
  "A1.opening|Сбой|A1.start",
  "A1.opening|Нет сети|A1.start.offline",
  "A1.opening|Сессия истекла|A1.session",
);
flow(
  "login",
  "Первый вход",
  "A1 A1.loading ON.start",
  "A1|Сменить язык|A1.language",
  "A1.loading|Отменить в Google|A1.cancel",
  "A1.loading|Доступ закрыт|A1.denied",
);
flow(
  "return",
  "Повторный вход",
  "A1.session A1.loading H1",
);
flow(
  "login-errors",
  "Проблемы со входом",
  "A1 A1.loading A1.error",
  "A1|Нет сети|A1.offline",
);
flow(
  "restore",
  "Вернуться до удаления аккаунта",
  "A1.deleted A1.loading H1.restored",
);
flow("legal", "Документы", "A1 AUTH.privacy", "A1|Условия|AUTH.terms");
flow(
  "invite",
  "Вход по приглашению",
  "A4 A1.loading H1.join H1.accepted",
  "A1.loading|Первый вход|ON.start",
  "A1.loading|Уже в списке|H1.member W2",
  "A1.loading|Ссылка истекла|H1.expired",
  "A1.loading|Ссылка в LifeBase|H1.already",
);
section("Онбординг", "spark");
flow(
  "start",
  "Настроить профиль",
  "ON.start ON.name ON.check ON.free ON.theme ON.sections ON.selected ON.saving ON.done H1.first",
);
flow(
  "nickname",
  "Проверить никнейм",
  "ON.name ON.check ON.free",
  "ON.name|Пустое поле|ON.empty",
  "ON.name|Формат|ON.invalid",
  "ON.check|Занят|ON.taken",
  "ON.check|Нет ответа|ON.network",
);
flow(
  "resume",
  "Вернуться к настройке",
  "ON.exit ON.resume ON.theme ON.sections",
);
flow(
  "save",
  "Завершить настройку",
  "ON.selected ON.saving ON.done",
  "ON.saving|Сбой|ON.failure",
  "ON.saving|Нет сети|ON.offline",
  "ON.saving|Никнейм занят|ON.conflict",
);
section("Главная", "home");
flow(
  "home",
  "Обзор дня",
  "H1.first H1 H1.compact",
  "H1|Длинный текст|H1.long",
  "H1|Возврат|H1.return",
);
flow(
  "empty",
  "День без задач",
  "H1.empty C1.empty",
  "H1.empty|После настройки|H1.tomorrow H1.clear",
);
flow(
  "activity",
  "Занятие на сегодня",
  "H1 H1.practice H1.version TRAIN.practice",
  "H1|Продолжить|H1.resume T5",
  "H1|Пропустить|H1.skip H1.skipped",
  "H1|Взвеситься|H1.remind",
);
flow(
  "film",
  "Фильм и оценка",
  "H1 H1.remindFilm",
  "H1.remindFilm|Оценить|H1.rating",
);
flow(
  "incoming",
  "Принять приглашение",
  "H2 H1.invited H1.answer H1.accepted",
  "H1.answer|Отклонить|H1.declined",
  "H2|Нет тренировки|H1.invite",
);
flow(
  "order",
  "Порядок карточек",
  "H1 HOME.order HOME.drag HOME.saving",
  "HOME.drag|Выйти без сохранения|HOME.leave",
  "HOME.saving|Ошибка|HOME.failed",
);
flow(
  "loading",
  "Загрузка главной",
  "H1.loading H1",
  "H1.loading|Ошибка|H1.error",
  "H1.loading|Нет сети|H1.offline",
);
flow("travel", "Другой часовой пояс", "H1.zone H1");
flow(
  "waiting",
  "Неотправленные записи",
  "H1.waiting H1",
  "H1.waiting|Сервер не принял|H1.refused CAL.day",
);
section("Напоминания", "bell");
flow(
  "remind-do",
  "Сделать по напоминанию",
  "H1.reminders Z.history.add H1.remindDone",
  "H1.reminders|Нет тренировки|H1.remind",
);
flow(
  "remind-lead",
  "Самое важное становится главным",
  "H1.remind Z.history.add H1.remindDone",
  "H1.remind|Важнее просмотр|H1.remindFilm",
);
flow(
  "remind-later",
  "Отложить",
  "H1.reminders H1.remindMenu H1.remindLater",
  "H1.reminders|Не каждый день|H1.remindWeekly",
  "H1.remindMenu|Сбой|H1.remindFailed",
);
flow(
  "remind-off",
  "Отключить и вернуть",
  "H1.remindMenu H1.remindOff PROFILE.root PROFILE.reminders.off PROFILE.reminders",
);
flow(
  "remind-set",
  "Настроить частоту и важность",
  "PROFILE.root PROFILE.reminders PROFILE.reminders.daily PROFILE.reminders.weekly PROFILE.reminders.saved",
  "PROFILE.reminders|По событию|PROFILE.reminders.event",
  "PROFILE.reminders.weekly|Вернуть базовые настройки|PROFILE.reminders.daily",
  "PROFILE.reminders.weekly|Неверная дата|PROFILE.reminders.date",
  "PROFILE.reminders.weekly|Сбой|PROFILE.reminders.error",
);
flow(
  "remind-since",
  "Срок после события, заготовка для разделов",
  "PROFILE.reminders PROFILE.reminders.since",
);
flow(
  "remind-open",
  "Открыть список напоминаний",
  "PROFILE.reminders.loading PROFILE.reminders",
  "PROFILE.reminders.loading|Сбой|PROFILE.reminders.failed",
  "PROFILE.reminders.loading|Нет сети|PROFILE.reminders.offline",
  "PROFILE.reminders.loading|Нет разделов|PROFILE.reminders.empty C1.empty",
);
section("Разделы", "grid");
flow(
  "catalog",
  "Каталог разделов",
  "C1.empty",
  "C1.empty|Включить тренировки|TRAIN.today.empty",
  "C1.empty|Включить киносписки|W1.empty",
  "C1.empty|Включить здоровье|Z.weight.empty",
);
flow(
  "open-sections",
  "Открыть раздел",
  "C1.all",
  "C1.all|Тренировки|TRAIN.today",
  "C1.all|Киносписки · несколько списков|W1",
  "C1.all|Киносписки · один|W2",
  "C1.all|Здоровье|Z.weight",
  "C1.all|Сегодня|H1",
  "C1.all|Профиль|PROFILE.root",
  "C1.all|Настройка прервана|SEC.resume",
  "SEC.resume|Продолжить настройку|PROG.new",
);
flow(
  "disable",
  "Отключить и вернуть",
  "C1.all",
  "C1.all|⋯ Тренировки|SEC.disable",
  "SEC.disable|Отключить|SEC.off",
  "SEC.off|Включить снова|TRAIN.today",
  "SEC.disable|Отмена|C1.all",
  "SEC.disable|Ошибка|SEC.disableError",
  "SEC.disableError|Повторить|SEC.off",
  "C1.all|⋯ Киносписки|SEC.movieOff",
  "SEC.movieOff|Отключить|SEC.moviesDisabled",
  "SEC.movieOff|Отмена|C1.all",
  "SEC.moviesDisabled|Включить снова|W1",
  "C1.all|⋯ Здоровье|SEC.healthOff",
  "SEC.healthOff|Отмена|C1.all",
  "SEC.healthOff|Отключить|C1",
  "C1|Включить снова|Z.weight",
);
flow(
  "catalog-error",
  "Сбой подключения",
  "SEC.loading C1",
  "C1|Включить здоровье|Z.weight.empty",
  "C1|Ошибка включения|SEC.error",
  "SEC.error|Включить снова|Z.weight.empty",
  "C1|Нет сети|SEC.offline",
  "SEC.offline|Включить после подключения|Z.weight.empty",
);
section("Профиль", "user");
flow(
  "name",
  "Изменить имя",
  "PROFILE.root PROFILE.data PROFILE.data.name PROFILE.data.saving PROFILE.root.long",
  "PROFILE.data.name|Ошибка ввода|PROFILE.data.invalid",
  "PROFILE.data.name|Выйти без сохранения|PROFILE.data.leave",
);
flow(
  "nick",
  "Сменить никнейм",
  "PROFILE.data PROFILE.data.nick PROFILE.data.free PROFILE.data.confirm PROFILE.data.locked",
  "PROFILE.data.nick|Формат|PROFILE.data.format",
  "PROFILE.data.nick|Занят|PROFILE.data.taken",
  "PROFILE.data.nick|Зарезервирован|PROFILE.data.reserved",
);
flow(
  "data-error",
  "Ошибки сохранения",
  "PROFILE.data.name PROFILE.data.saving PROFILE.data.error",
  "PROFILE.data.name|Нет сети|PROFILE.data.offline",
);
flow(
  "avatar",
  "Заменить аватар",
  "PROFILE.avatar PROFILE.avatar.crop PROFILE.avatar.upload PROFILE.root.photo PROFILE.avatar.photo",
  "PROFILE.avatar|Стандартный аватар|PROFILE.avatar.choose PROFILE.avatar.discard",
  "PROFILE.avatar|Файл не подходит|PROFILE.avatar.invalid",
  "PROFILE.avatar.upload|Сбой|PROFILE.avatar.error",
  "PROFILE.avatar.upload|Нет сети|PROFILE.avatar.offline",
);
flow(
  "theme",
  "Тема и язык",
  "PROFILE.root PROFILE.ui PROFILE.ui.light",
  "PROFILE.ui|Тёмная тема|PROFILE.ui.dark",
);
flow(
  "zone",
  "Часовой пояс",
  "PROFILE.ui PROFILE.ui.zone PROFILE.ui.search PROFILE.ui.saved",
  "PROFILE.ui.zone|Автоматически|PROFILE.ui.device",
  "PROFILE.ui.search|Нет результатов|PROFILE.ui.empty",
  "PROFILE.ui.zone|Пояс недоступен|PROFILE.ui.manual",
  "PROFILE.ui.search|Нет сети|PROFILE.ui.offline",
  "PROFILE.ui.search|Сбой|PROFILE.ui.error",
);
flow(
  "friends",
  "Пригласить в LifeBase",
  "P11.empty P11.pending P11.link P11 P11.revoke P11.revoked",
  "P11|Лимит|P11.limit",
  "P11.pending|Сбой|P11.error",
  "P11.pending|Нет сети|P11.offline",
);
flow(
  "account",
  "Удалить аккаунт",
  "PROFILE.account PROFILE.account.expand PROFILE.account.ready PROFILE.account.pending A1.deleted",
  "PROFILE.account.expand|Ошибка ввода|PROFILE.account.invalid",
  "PROFILE.account.ready|Сбой|PROFILE.account.error",
  "PROFILE.account.ready|Нет сети|PROFILE.account.offline",
);
flow(
  "about",
  "О приложении",
  "PROFILE.root PROFILE.about",
  "PROFILE.about|Политика|AUTH.privacy",
  "PROFILE.about|Условия|AUTH.terms",
  "PROFILE.about|Источник данных|PROFILE.about.tmdb",
  "PROFILE.about|Нет сети|PROFILE.about.offline",
);
flow(
  "feedback",
  "Сообщить об ошибке или идее",
  "PROFILE.root PROFILE.feedback PROFILE.feedback.pending PROFILE.feedback.sent",
  "PROFILE.feedback|Идея|PROFILE.feedback.idea",
  "PROFILE.feedback|Фото не подходит|PROFILE.feedback.photo",
  "PROFILE.feedback|Уйти без отправки|PROFILE.feedback.leave",
  "PROFILE.feedback|Нет сети|PROFILE.feedback.offline",
  "PROFILE.feedback.pending|Сбой|PROFILE.feedback.error",
  "PROFILE.feedback.pending|Лимит|PROFILE.feedback.limit",
);
flow(
  "profile",
  "Открыть профиль",
  "PROFILE.root.loading PROFILE.root",
  "PROFILE.root.loading|Сбой|PROFILE.root.error",
  "PROFILE.root.loading|Нет сети|PROFILE.root.offline",
);
flow(
  "logout",
  "Выйти",
  "PROFILE.root PROFILE.root.signout A1",
  "PROFILE.root|Остались изменения|PROFILE.root.unsynced",
  "PROFILE.root.signout|Сбой|PROFILE.root.exitError",
);
section("Нейросеть", "spark");
flow(
  "assistant-link",
  "Подключить по ссылке",
  "PROFILE.root PROFILE.assistants.first PROFILE.connect.closed PROFILE.connect PROFILE.connect.pending PROFILE.assistants.new PROFILE.assistants",
  "PROFILE.connect|Просит программа|PROFILE.connect.program",
  "PROFILE.connect|Уже подключена другая|PROFILE.connect.replace",
  "PROFILE.connect|Запрос неверный|PROFILE.connect.wrong",
  "PROFILE.connect|Запрос не проверен|PROFILE.connect.failed",
  "PROFILE.connect|Нет сети|PROFILE.connect.offline",
  "PROFILE.connect.pending|Сбой|PROFILE.connect.error",
);
flow(
  "assistant-key",
  "Подключить по ключу",
  "PROFILE.assistants.first PROFILE.assistants.key PROFILE.assistants.creating PROFILE.assistants.ready PROFILE.assistants.copied PROFILE.assistants.byKey",
  "PROFILE.assistants.creating|Сбой|PROFILE.assistants.keyError",
  "PROFILE.assistants.ready|Браузер не дал скопировать|PROFILE.assistants.manual",
);
flow(
  "assistant-another",
  "Заменить нейросеть",
  "PROFILE.assistants PROFILE.assistants.another PROFILE.assistants.replace PROFILE.assistants.ready",
);
flow(
  "assistant-log",
  "Проверить, что она меняла",
  "PROFILE.assistants PROFILE.assistants.log",
);
flow(
  "assistant-off",
  "Отключить нейросеть",
  "PROFILE.assistants PROFILE.assistants.disconnect PROFILE.assistants.off",
  "PROFILE.assistants.disconnect|Сбой|PROFILE.assistants.disconnectError",
);
flow(
  "assistant-loading",
  "Загрузка страницы нейросети",
  "PROFILE.assistants.loading PROFILE.assistants",
  "PROFILE.assistants.loading|Сбой|PROFILE.assistants.failed",
  "PROFILE.assistants.loading|Нет сети|PROFILE.assistants.offline",
);
section("Друзья", "people");
flow(
  "friend-answer",
  "Ответить на запрос",
  "H1.friends H1.friendsDone",
  "H1.friends|Запросов несколько|H1.friendsMany PROFILE.friends.several",
  "H1.friends|Других дел нет|H1.friendsFree",
  "PROFILE.friends.several|Принять|PROFILE.friends.accepted",
  "PROFILE.friends.several|Отклонить|PROFILE.friends.declined",
  "PROFILE.friends.several|Сбой|PROFILE.friends.error",
);
flow(
  "friend-add",
  "Добавить друга",
  "PROFILE.friends.menu PROFILE.friends PROFILE.friends.add PROFILE.friends.asked",
  "PROFILE.friends.add|Найти по никнейму|PROFILE.friends.found",
  "PROFILE.friends.add|Человек уже отправил запрос|PROFILE.friends.mutual",
  "PROFILE.friends.add|Никого не нашлось|PROFILE.friends.nobody P11",
  "PROFILE.friends.add|Уже в друзьях|PROFILE.friends.already",
  "PROFILE.friends.add|Свой никнейм|PROFILE.friends.self",
  "PROFILE.friends.add|Слишком много поисков|PROFILE.friends.often",
  "PROFILE.friends.found|Друзей слишком много|PROFILE.friends.limit",
  "PROFILE.friends.found|Уже просили три раза|PROFILE.friends.again",
  "PROFILE.friends.asked|Человек отклонил|PROFILE.friends.gone",
);
flow(
  "friend-remove",
  "Убрать из друзей",
  "PROFILE.friends PROFILE.friends.remove PROFILE.friends.removed",
);
flow(
  "friend-open",
  "Открыть друзей",
  "PROFILE.friends.loading PROFILE.friends",
  "PROFILE.friends.loading|Друзей пока нет|PROFILE.friends.empty PROFILE.friends.add",
  "PROFILE.friends.loading|Сбой|PROFILE.friends.failed",
  "PROFILE.friends.loading|Нет сети|PROFILE.friends.offline",
);
flow(
  "friend-pick",
  "Поручить другу, заготовка для плана дня",
  "PROFILE.friends.pick",
  "PROFILE.friends.pick|Друзей нет|PROFILE.friends.pickNone PROFILE.friends.add",
);
section("Киносписок", "film");
flow(
  "first-list",
  "Создать первый список",
  "W1.empty SHARE.list.new W2.empty",
  "W1.empty|По приглашению|H1.join W2",
);
flow(
  "lists",
  "Выбрать список",
  "W1.loading W1 W2.multiple",
  "W1.loading|Сбой|W1.error",
  "W1.loading|Нет сети|W1.offline",
  "W1|Нет доступа|W1.lost",
);
flow(
  "list",
  "Открыть киносписок",
  "W2.loading W2 W3",
  "W2|Личный|W2.personal W3.personal",
  "W2|Длинные названия|W2.long",
  "W2|Конец страницы|W2.more",
  "W2|Прокрутка вниз|W2.scrolled",
  "W2.loading|Сбой|W2.error",
  "W2.loading|Нет сети|W2.offline",
);
flow(
  "search",
  "Поиск и фильтры",
  "W2 W2.search WL.filters WL.filters.selected W2.filtered",
  "W2.search|Ничего не найдено|W2.none",
);
flow(
  "details",
  "Карточка фильма",
  "W2 W3",
  "W2|Сериал|W3.series W3.episode",
  "W2|Поставить в план|W3.wanted W3.plan W3.planned",
  "W2|Нет постера|W3.missing",
  "W2|Ошибка|W3.error",
  "W2|Нет сети|W3.offline",
);
flow(
  "add",
  "Добавить фильм",
  "W2.empty TITLE.add.start TITLE.add TITLE.add.preview W2.added",
  "TITLE.add.start|Вручную|TITLE.add.invalid",
  "TITLE.add.start|Поиск|TITLE.add.loading",
  "TITLE.add.loading|Нет результатов|TITLE.add.empty",
  "TITLE.add.loading|Сбой|TITLE.add.error",
);
flow(
  "edit",
  "Изменить или удалить",
  "W3 TITLE.edit TITLE.edit.saving W3",
  "TITLE.edit|Выйти без сохранения|TITLE.edit.leave",
  "TITLE.edit.saving|Ошибка|TITLE.edit.error",
  "W3|Сериал|TITLE.edit.series",
  "W3|Удалить|TITLE.delete W2",
);
flow(
  "rate",
  "Быстрая оценка",
  "W2 W2.rating W2.rating.chosen W2.rating.next W2.rated",
  "W2.rating|Ошибка|W2.rating.error",
  "W2.rating.next|Вернуться к прошлому|W2.rating.back W2.rating.chosen",
);
flow(
  "settings",
  "Управление списком",
  "W2 SHARE.list SHARE.list.edit SHARE.list.saving W2",
  "SHARE.list.edit|Выйти без сохранения|SHARE.list.leave",
  "SHARE.list.saving|Ошибка|SHARE.list.error",
  "SHARE.list|Удалить|SHARE.list.delete W1",
  "SHARE.list|Второй список|SHARE.list.new W2.empty",
  "W1|Лимит списков|SHARE.list.limit",
  "W2|Не владелец|SHARE.list.member",
);
flow(
  "people",
  "Участники и владелец",
  "SHARE.list SHARE.people SHARE.people.owner SHARE.list.member",
  "SHARE.people|Исключить|SHARE.people.remove",
);
flow(
  "share",
  "Пригласить в список",
  "SHARE.list SHARE.invite SHARE.invite.sent H1.answer",
  "SHARE.invite|По никнейму|SHARE.invite.found SHARE.invite.waiting",
  "SHARE.invite.found|Опечатка|SHARE.invite.nobody",
  "SHARE.invite.found|Уже в списке|SHARE.invite.already",
  "SHARE.invite|Знакомых нет|SHARE.invite.empty",
  "SHARE.invite|Лимит|SHARE.invite.limit",
  "SHARE.invite|По ссылке|SHARE.invite.link H1.join",
  "SHARE.invite|Отозвать|SHARE.invite.revoke",
  "SHARE.invite.link|Ссылка истекла|H1.expired",
);
flow(
  "labels",
  "Метки",
  "SHARE.list SHARE.labels SHARE.labels.new",
  "SHARE.labels|Изменить|SHARE.labels.edit SHARE.labels.delete",
);
flow(
  "leave",
  "Покинуть список",
  "SHARE.list SHARE.leave",
  "SHARE.list|Владелец|SHARE.leave.owner",
  "SHARE.list|Последний участник|SHARE.leave.last",
);
section("Тренировки", "pulse");
flow(
  "train",
  "Провести тренировку",
  "TRAIN.today T5.start.warm T5.start T5 T5.complete T5.complete.cool TRAIN.result TRAIN.today.done",
  "TRAIN.today|Нет занятий|TRAIN.today.empty PROG.new",
  "TRAIN.today|Другая тренировка|TRAIN.today.choose T5.start.warm",
  "TRAIN.today|После перерыва|TRAIN.today.break PROG.ai.fix",
  "T5|Описание упражнения|T5.exercise PROG.edit.load",
  "TRAIN.today|День отдыха|TRAIN.today.rest T5",
  "T5|Закрыть и вернуться позже|TRAIN.today.open T5",
  "T5|Вернуться к разогреву|T5.warm",
  "T5.start|Сразу к заминке|T5.start.cool",
  "T5.complete|Вернуться к разогреву|T5.complete.warm",
);
flow(
  "timer",
  "Таймер отдыха",
  "T5 TRAIN.timer TRAIN.timer.done T5.complete",
  "TRAIN.timer|Пауза|TRAIN.timer.paused",
  "TRAIN.timer|Уведомления выключены|TRAIN.timer.hint",
);
flow(
  "exercise",
  "Упражнение на время",
  "T5 TRAIN.timer.prepare TRAIN.timer.exercise TRAIN.timer",
  "TRAIN.timer.prepare|На каждую сторону|TRAIN.timer.side",
);
flow(
  "practice",
  "Сделать зарядку",
  "TRAIN.today TRAIN.practice TRAIN.today.done",
  "TRAIN.practice|Короткая версия|TRAIN.practice.short",
  "TRAIN.practice|Описание упражнения|TRAIN.practice.exercise",
  "TRAIN.practice|Завершить раньше|TRAIN.practice.finish",
);
flow(
  "result",
  "Итог занятия",
  "T5.complete.cool TRAIN.result TRAIN.result.delete",
  "T5.complete.cool|Завершить раньше|T5.cool T5.finish TRAIN.result.partial",
);
flow(
  "program",
  "Добавить программу",
  "PROG.list.empty PROG.new PROG.new.samples PROG.new.preview PROG.card.days PROG.card",
  "PROG.new|Ошибка в файле|PROG.new.invalid PROG.edit.load",
  "PROG.new|С нуля|PROG.practice.empty PROG.card.days",
);
flow(
  "assistant",
  "Составить с нейросетью",
  "PROG.new PROG.ai PROG.ai.copied PROG.new.preview PROG.card.days PROG.card",
  "PROG.ai|Что в запросе|PROG.ai.text",
  "PROG.ai.copied|Вставить JSON|PROG.ai.paste",
  "PROG.ai.copied|Это не JSON|PROG.ai.invalid",
  "PROG.ai.copied|JSON обрывается|PROG.ai.cut",
  "PROG.ai.copied|Другой JSON|PROG.ai.foreign",
  "PROG.ai.copied|Лишние поля|PROG.new.skipped",
);
flow(
  "next-program",
  "Обновить программу",
  "PROG.card PROG.ai.fix PROG.ai.next PROG.card",
  "PROG.ai.fix|Вставить JSON|PROG.ai.paste.fix",
  "PROG.ai.fix|Что в запросе|PROG.ai.text.fix",
);
flow(
  "finished",
  "Программа пройдена",
  "T5.complete.cool TRAIN.result.last PROG.ai.fix PROG.ai.next",
  "TRAIN.result.last|Решу позже|TRAIN.today.over PROG.card.over",
);
flow(
  "routine",
  "Изменить простое занятие",
  "PROG.list PROG.card.practice PROG.practice PROG.practice.item PROG.practice.saving",
  "PROG.practice|Добавить упражнение|PROG.practice.new",
  "PROG.practice|Выйти без сохранения|PROG.practice.leave",
  "PROG.practice.saving|Ошибка|PROG.practice.error",
);
flow(
  "days",
  "Изменить расписание",
  "PROG.list PROG.card PROG.card.days",
);
flow(
  "look",
  "Посмотреть упражнения",
  "PROG.list PROG.card PROG.card.a PROG.card.a.next",
  "PROG.card|Низ|PROG.card.b PROG.card.b.next",
  "PROG.list|Зарядка|PROG.card.practice PROG.card.full",
  "PROG.card.practice|Короткая версия|PROG.card.short",
);
flow(
  "editor",
  "Редактор программы",
  "PROG.card PROG.edit PROG.edit.day PROG.edit.load",
  "PROG.edit.load|Одинаковые подходы|PROG.edit.load.same",
  "PROG.edit.load|Упражнение на время|PROG.edit.load.time",
  "PROG.edit.day|Новое упражнение|PROG.edit.load.new",
  "PROG.edit.day|Переставить|PROG.edit.day.drag",
  "PROG.edit.day|Изменить этап|PROG.edit.stage",
  "PROG.edit|Сохранить|PROG.edit.saving PROG.edit.error",
  "PROG.edit|Выйти|PROG.confirm",
);
flow(
  "archive",
  "Архив программ",
  "PROG.card PROG.card.menu PROG.archive.confirm PROG.archive PROG.archive.menu PROG.archive.delete",
  "PROG.card|Меню зарядки|PROG.card.practice.menu",
  "PROG.archive.menu|Восстановить или начать заново|PROG.card.days",
);
flow(
  "calendar",
  "День в календаре",
  "CAL.day TRAIN.today.miss",
  "CAL.day|Открыть запись|T5.record T5.record.cool T5.complete",
  "T5.record|Разогрев|T5.record.warm",
  "T5.record|Удалить запись|T5.record.delete",
  "CAL.day|Запись зарядки|TRAIN.practice.record TRAIN.practice.record.delete",
  "CAL.day|Сделано не до конца|TRAIN.practice.record.partial",
  "CAL.day|Загрузка|CAL.day.loading CAL.day.error",
);
flow(
  "bulk",
  "Отметить пропуски",
  "CAL.day CAL.bulk CAL.day",
);
flow(
  "stats",
  "Статистика",
  "CAL.stats CAL.stats.year",
  "CAL.stats|Нет данных|CAL.stats.empty",
  "CAL.stats|Загрузка|CAL.stats.loading CAL.stats.error",
);
flow(
  "pictures",
  "Движущиеся картинки (после этапа 11)",
  "T5 T5.exercise.picture",
);
flow(
  "train-loading",
  "Загрузка раздела",
  "TRAIN.today.loading TRAIN.today",
  "TRAIN.today.loading|Сбой|TRAIN.today.error",
  "TRAIN.today|Мои занятия|PROG.list.loading PROG.list.error",
);
section("Здоровье", "heart");
flow(
  "weight",
  "Записать вес",
  "Z.weight.empty SEC.pending Z.weight",
  "Z.weight.empty|Неверный вес|Z.weight.invalid",
  "SEC.pending|Ошибка сохранения|SEC.retry",
  "SEC.retry|Повторить|SEC.pending Z.weight",
);
flow(
  "replace-weight",
  "Изменить вес за сегодня",
  "Z.weight Z.history.edit Z.weight",
  "Z.weight|Сегодня ещё не записан|Z.weight.due Z.history.add",
);
flow(
  "before",
  "Вес перед занятием",
  "TRAIN.today Z.weight.before T5",
  "TRAIN.today|С главной|H1 Z.history.add",
);
flow(
  "goal",
  "Установить цель",
  "Z.goal.none Z.goal Z.weight",
);
flow(
  "history",
  "История веса",
  "Z.weight Z.history.edit Z.history.delete",
  "Z.weight|Другой день|Z.history.add",
);
flow(
  "health-loading",
  "Загрузка раздела",
  "Z.weight.loading Z.weight",
  "Z.weight.loading|Сбой|Z.weight.error",
  "Z.weight.loading|Нет сети|Z.weight.offline",
);
section("Траты: выписка", "wallet");
flow(
  "statement",
  "Загрузить выписку",
  "EXP.overview.first EXP.upload.first EXP.upload.reading EXP.result EXP.sort.transfer EXP.sort.done EXP.overview.past",
  "EXP.upload.reading|Вопросов нет|EXP.result.clear",
  "EXP.upload.reading|Всё уже было|EXP.result.repeat",
  "EXP.result|Позже|EXP.overview.questions",
);
flow(
  "statement-again",
  "Следующая выписка",
  "EXP.overview EXP.upload EXP.upload.reading EXP.result.clear",
  "EXP.upload|Свой банк|EXP.upload.own",
);
flow(
  "statement-partly",
  "Прочиталось не всё",
  "EXP.upload.reading EXP.result.partly EXP.fix EXP.fix.copied EXP.fix.checking EXP.fix.right EXP.result",
  "EXP.upload.reading|Строка неизвестна|EXP.result.sums",
  "EXP.result.partly|Добавить как есть|EXP.result.added EXP.overview.past",
  "EXP.result.partly|Не добавлять|EXP.upload",
  "EXP.fix.copied|Вставить текст|EXP.fix.paste",
  "EXP.fix.checking|Ответ не подошёл|EXP.fix.wrong",
);
flow(
  "statement-failed",
  "Выписка не прочиталась",
  "EXP.upload.reading EXP.failed EXP.upload",
  "EXP.upload.reading|Пароль|EXP.failed.locked",
  "EXP.upload.reading|Сбой сети|EXP.failed.network",
);
flow(
  "sort",
  "Разобрать непонятные операции",
  "EXP.sort.transfer EXP.sort.aside EXP.sort.saving EXP.sort EXP.sort.money EXP.sort.cash EXP.sort.done",
  "EXP.sort.transfer|Считать тратой|EXP.sort.spent",
  "EXP.sort.transfer|Пропустить|EXP.sort.later EXP.overview.questions",
  "EXP.sort.saving|Сбой|EXP.sort.error",
  "EXP.sort|Предыдущий|EXP.sort.answered",
  "EXP.sort|Раскрыть операции|EXP.sort.opened",
);
flow(
  "sort-several",
  "Несколько переводов одному человеку",
  "EXP.sort.several EXP.sort",
  "EXP.sort.several|Они разные|EXP.sort.transfer",
);
flow(
  "bank",
  "Моего банка нет в списке",
  "EXP.upload.first EXP.bank EXP.bank.file EXP.bank.copied EXP.bank.checking EXP.bank.right EXP.result.clear",
  "EXP.bank.copied|Вставить текст|EXP.bank.paste",
  "EXP.bank.checking|Ответ не подошёл|EXP.bank.wrong",
  "EXP.bank.right|Выйти без сохранения|EXP.bank.leave",
);
flow(
  "uploads",
  "Загруженные выписки",
  "EXP.upload EXP.upload.one EXP.upload.undo EXP.upload.undone",
  "EXP.upload|Показать все|EXP.upload.all",
  "EXP.upload|Удалить свой банк|EXP.upload.own EXP.upload.delete",
);
flow(
  "expenses-loading",
  "Загрузка страниц",
  "EXP.upload.loading EXP.upload",
  "EXP.upload.loading|Сбой|EXP.upload.error",
  "EXP.upload.loading|Нет сети|EXP.upload.offline",
);
flow(
  "sort-loading",
  "Загрузка вопросов",
  "EXP.sort.loading EXP.sort.transfer",
  "EXP.sort.loading|Сбой|EXP.sort.failed",
);
section("Траты: раздел", "wallet");
flow(
  "expenses-first",
  "Включить раздел",
  "C1.expenses EXP.overview.first EXP.upload.first",
  "EXP.overview.first|Записать вручную|EXP.add",
);
flow(
  "expenses-month",
  "Посмотреть месяц",
  "EXP.overview EXP.list EXP.item EXP.item.saved",
  "EXP.overview|Прошлый месяц|EXP.overview.past",
  "EXP.overview|В этом месяце пусто|EXP.overview.empty EXP.overview.past",
  "EXP.list|Перевод|EXP.item.transfer",
  "EXP.item|Выйти без сохранения|EXP.item.leave",
);
flow(
  "expenses-find",
  "Найти операцию",
  "EXP.list EXP.list.found EXP.item.receipt",
  "EXP.list|Не нашлось|EXP.list.nothing",
  "EXP.list|Пустой месяц|EXP.list.empty",
  "EXP.item.receipt|Убрать чек|EXP.item.receiptDelete",
);
flow(
  "expenses-shops",
  "Сколько уходит в магазине",
  "EXP.shops EXP.shop EXP.good",
  "EXP.shops|Чеков ещё нет|EXP.shop.bare EXP.add",
  "EXP.shops|Не нашлось|EXP.shops.nothing",
  "EXP.shops|Операций ещё нет|EXP.shops.empty",
);
flow(
  "expenses-goods",
  "Сколько стоит товар",
  "EXP.goods EXP.good EXP.good.merge EXP.good.merged",
  "EXP.goods|Не нашлось|EXP.goods.nothing",
  "EXP.goods|Чеков ещё нет|EXP.goods.empty",
);
flow(
  "receipt",
  "Добавить чек по QR-коду",
  "EXP.add EXP.add.scan EXP.add.reading EXP.add.added EXP.item.receipt",
  "EXP.add|По ссылке|EXP.add.link EXP.add.reading",
  "EXP.add.scan|Камера закрыта|EXP.add.denied EXP.add.reading",
  "EXP.add.reading|QR-код не виден|EXP.add.noCode",
  "EXP.add.reading|Другой оператор|EXP.add.foreign EXP.ai",
  "EXP.add.reading|Чека у оператора нет|EXP.add.missing",
  "EXP.add.added|Покупки в выписках ещё нет|EXP.item.alone",
);
flow(
  "manual",
  "Записать трату вручную",
  "EXP.add.manual EXP.add.typing EXP.add.saved EXP.item.manual",
  "EXP.add.manual|Нового места ещё нет|EXP.add.fresh",
  "EXP.add.manual|Доход|EXP.add.income",
  "EXP.add.manual|Не всё заполнено|EXP.add.wrong",
  "EXP.item.manual|Удалить|EXP.item.delete",
);
flow(
  "receipts-ai",
  "Чеки через нейросеть",
  "EXP.add EXP.ai EXP.ai.copied EXP.ai.checking EXP.ai.found EXP.ai.one EXP.ai.fixed EXP.ai.added",
  "EXP.ai.copied|Вставить текст|EXP.ai.paste",
  "EXP.ai.checking|Ответ не подошёл|EXP.ai.wrong",
  "EXP.ai.fixed|Выйти без сохранения|EXP.ai.leave",
);
flow(
  "expenses-categories",
  "Категории и лимиты",
  "EXP.settings EXP.categories EXP.categories.edit",
  "EXP.categories|Новая|EXP.categories.new EXP.categories.leave",
  "EXP.categories.edit|Удалить|EXP.categories.delete",
);
flow(
  "expenses-rules",
  "Поправить свой ответ",
  "EXP.settings EXP.rules EXP.rules.one EXP.rules.past EXP.rules.changed",
  "EXP.rules.one|Забыть ответ|EXP.rules.forget",
  "EXP.rules|Ответ о человеке|EXP.rules.person",
  "EXP.rules|Не нашлось|EXP.rules.nothing",
  "EXP.rules|Ответов ещё нет|EXP.rules.empty",
);
flow(
  "expenses-reminders",
  "Напоминания о чеках и выписке",
  "H1.expenses EXP.upload EXP.result",
  "H1.expenses|Добавить чек|EXP.add",
  "H1.expenses|Настроить|EXP.reminders EXP.reminders.statement",
  "EXP.reminders|Срок для чеков|EXP.reminders.receipts",
  "EXP.reminders|Отключить|EXP.reminders.off",
);
flow(
  "expenses-loading-all",
  "Загрузка страниц раздела",
  "EXP.overview.loading EXP.overview",
  "EXP.overview.loading|Сбой|EXP.overview.error",
  "EXP.overview.loading|Нет сети|EXP.overview.offline",
  "EXP.overview.loading|Операции|EXP.list.loading EXP.list.error",
  "EXP.overview.loading|Магазины|EXP.shops.loading EXP.shops.error",
  "EXP.overview.loading|Товары|EXP.goods.loading EXP.goods.error",
  "EXP.overview.loading|Категории|EXP.categories.loading EXP.categories.error",
  "EXP.overview.loading|Ответы|EXP.rules.loading EXP.rules.error",
);
section("Дом и кухня: склад", "fridge");
flow(
  "storage-first",
  "Включить раздел и заполнить",
  "C1.storage STO.overview.first STO.overview.add STO.new STO.new.filled STO.new.saved",
  "STO.overview.first|Чеки уже есть|STO.overview.taken STO.receipts",
  "STO.overview.first|Чеков за неделю нет|STO.overview.noReceipts",
  "STO.new|По весу|STO.new.weight",
  "STO.new|На глаз|STO.new.level",
  "STO.new.filled|Такое название есть|STO.new.wrong",
  "STO.new.filled|Больше не помещается|STO.new.limit",
  "STO.new.filled|Выйти без сохранения|STO.new.leave",
);
flow(
  "storage-overview",
  "Посмотреть, что требует внимания",
  "STO.overview STO.menu",
  "STO.overview|Ничего не требуется|STO.overview.calm",
  "STO.overview|Ещё есть|STO.overview.later",
  "STO.overview|Закончилось|STO.overview.gone STO.buy",
  "STO.overview|Больше не нужно|STO.overview.never",
);
flow(
  "storage-stock",
  "Найти товар и записать расход",
  "STO.stock STO.stock.found STO.item STO.item.saved",
  "STO.stock|Закончилось|STO.stock.gone",
  "STO.stock|Ничего не закончилось|STO.stock.goneEmpty",
  "STO.stock|Товаров много|STO.stock.more",
  "STO.stock|Не нашлось|STO.stock.nothing STO.new",
  "STO.item|Пополнить|STO.item.add",
  "STO.item|Исправить остаток|STO.item.set",
  "STO.item|Не число|STO.item.wrong",
  "STO.item|Много упаковок|STO.item.packs",
  "STO.item|На глаз|STO.item.level",
  "STO.item|Отменить запись|STO.item.undo",
  "STO.item|В список покупок|STO.item.listed",
  "STO.item|Закончилось|STO.item.gone STO.buy",
  "STO.item|Закончилось, берут на заказ|STO.item.goneOrder STO.orders",
  "STO.item|Закончилось, покупать не нужно|STO.item.goneOnly STO.stock.gone",
  "STO.stock|Давно не покупали|STO.item.question",
);
flow(
  "storage-photo",
  "Добавить фото товара",
  "STO.stock STO.item STO.item.photo STO.buy.item",
  "STO.item|Это не картинка|STO.item.photoWrong",
  "STO.item.photo|Убрать фото|STO.item.photoRemove",
);
flow(
  "storage-enough",
  "Задать, сколько достаточно",
  "STO.stock STO.item STO.minimum STO.buy",
  "STO.minimum|Своё число|STO.minimum.own",
  "STO.minimum|Минимум слишком большой|STO.minimum.over",
  "STO.minimum|Берут на заказ|STO.minimum.order",
);
flow(
  "storage-edit",
  "Изменить товар",
  "STO.item STO.item.edit STO.item.saved",
  "STO.item.edit|Считать по-другому|STO.item.recount",
  "STO.item.edit|Удалить|STO.item.delete",
  "STO.item.edit|Выйти без сохранения|STO.item.leave",
  "STO.item|Связать штрихкод|STO.scan.link",
);
flow(
  "storage-receipts",
  "Разобрать покупки из чека",
  "STO.overview STO.receipts STO.receipts.unnamed STO.receipts.ready STO.receipts.saved",
  "STO.receipts|Товар уже есть|STO.receipts.known STO.receipts.typing",
  "STO.receipts|Новый товар|STO.receipts.new",
  "STO.receipts|Не добавлять|STO.receipts.skip",
  "STO.receipts.unnamed|Выйти без сохранения|STO.receipts.leave",
  "STO.receipts.ready|Не сохранилось|STO.receipts.failed",
  "STO.receipts.saved|Исправить ответ|STO.receipts.done STO.receipts.reopen",
  "STO.receipts|Чеков ещё нет|STO.receipts.empty EXP.add",
);
flow(
  "storage-scan",
  "Отсканировать покупки без чека",
  "STO.overview.add STO.scan STO.scan.list STO.scan.added",
  "STO.scan|Камера закрыта|STO.scan.denied",
  "STO.scan|Камера не открылась|STO.scan.noCamera",
  "STO.scan|На фото нет кода|STO.scan.noCode",
  "STO.scan|Ввести цифры|STO.scan.digits STO.scan.misread",
  "STO.scan|Незнакомый штрихкод|STO.scan.unknown STO.scan.fill",
  "STO.scan.unknown|Товар уже есть|STO.scan.known",
  "STO.scan.list|Уточнить количество|STO.scan.exact",
  "STO.scan.list|Уже добавлено по чеку|STO.scan.received",
  "STO.scan|Это QR-код чека|STO.scan.receipt EXP.add.reading",
  "STO.scan.list|Нет сети|STO.scan.offline",
);
flow(
  "storage-buy",
  "Сходить в магазин",
  "STO.buy STO.buy.typing STO.buy.full STO.buy STO.buy.cart EXP.add",
  "STO.buy|Открыть товар|STO.buy.item",
  "STO.buy|Открыть запись словами|STO.buy.words",
  "STO.buy|Убрать товар|STO.buy.remove",
  "STO.buy|Убрать запись|STO.buy.removeWords",
  "STO.buy|Список длинный|STO.buy.shelves",
  "STO.buy|Ничего не вписано|STO.buy.blank",
  "STO.buy.full|Товар уже есть|STO.buy.known",
  "STO.buy.cart|Без чека|STO.buy.put STO.buy.putExact STO.buy.putReady STO.buy.finished",
  "STO.buy.put|Записано словами|STO.buy.putWords STO.buy.putReady",
  "STO.buy.cart|Только записи словами|STO.buy.putCrossOut STO.buy.finished",
  "STO.buy|Покупать нечего|STO.buy.empty",
);
flow(
  "storage-orders",
  "Заказать и получить",
  "STO.orders STO.orders.typing STO.orders.added STO.orders STO.orders.toWay STO.orders.ordered STO.orders.toReady STO.orders.ready STO.orders.rinseCome STO.orders.fill STO.orders.received STO.orders.archive",
  "STO.orders|Открыть то, что закончилось|STO.orders.item",
  "STO.orders|Открыть заказ|STO.orders.one",
  "STO.orders|Указать количество|STO.orders.much",
  "STO.orders|Ничего не вписано|STO.orders.new",
  "STO.orders|Получено, товара на складе нет|STO.orders.come STO.orders.toStock",
  "STO.orders|Удалить|STO.orders.remove",
  "STO.orders|Заказывать нечего|STO.orders.empty",
  "STO.orders|Загрузка|STO.orders.loading STO.orders.error",
);
flow(
  "storage-shop",
  "Идти по списку в магазине",
  "STO.buy STO.shop STO.shop.ticked STO.shop.shelf STO.shop.done EXP.add",
  "STO.shop|Посмотреть фото|STO.shop.photo",
  "STO.shop.shelf|Открыть корзину|STO.shop.cart",
  "STO.shop|Нет сети|STO.shop.offline",
  "STO.shop.done|Без чека|STO.buy.put",
  "STO.shop|Покупать нечего|STO.shop.empty",
  "STO.shop|Загрузка|STO.shop.loading STO.shop.error",
);
flow(
  "storage-loading",
  "Загрузка склада",
  "STO.overview.loading STO.stock.loading STO.item.loading STO.buy.loading STO.receipts.loading",
  "STO.overview.loading|Сбой|STO.overview.error",
  "STO.overview.loading|Нет сети|STO.overview.offline",
  "STO.stock.loading|Сбой|STO.stock.error",
  "STO.item.loading|Сбой|STO.item.error",
  "STO.buy.loading|Сбой|STO.buy.error",
  "STO.receipts.loading|Сбой|STO.receipts.error",
);
section("Дом и кухня: кухня и настройки", "fridge");
flow(
  "kitchen-menu",
  "Составить меню и приготовить",
  "STO.menu STO.menu.choose STO.menu.dish STO.menu.cooked STO.menu.done",
  "STO.menu|Меню пустое|STO.menu.empty",
  "STO.menu.choose|Не нашлось|STO.menu.chooseNothing",
  "STO.menu.choose|Рецептов ещё нет|STO.menu.chooseEmpty",
  "STO.menu.done|Вернуть продукты|STO.menu.cookedDish",
  "STO.menu.cookedDish|Убрать из меню|STO.menu.remove",
);
flow(
  "kitchen-recipes",
  "Открыть рецепт",
  "STO.recipes STO.recipe STO.recipe.added",
  "STO.recipes|Не нашлось|STO.recipes.nothing",
  "STO.recipe|Удалить|STO.recipe.delete",
);
flow(
  "kitchen-ai",
  "Рецепты от нейросети",
  "STO.recipes.empty STO.ai STO.ai.copied STO.ai.checking STO.ai.found STO.recipes.saved",
  "STO.ai|Не скопировалось|STO.ai.copyFailed",
  "STO.ai.copied|Вставить текст|STO.ai.paste",
  "STO.ai.checking|Ответ не подошёл|STO.ai.wrong",
);
flow(
  "storage-share",
  "Вести склад вместе",
  "STO.settings.alone STO.settings.invite STO.settings.copied STO.join STO.overview",
  "STO.settings.alone|Мест больше нет|STO.settings.full",
  "STO.join|Свой склад уже есть|STO.join.own",
  "STO.join|Вы уже здесь|STO.join.mine",
  "STO.join|Ссылка не работает|STO.join.broken",
  "STO.settings.copied|Выйти|STO.settings STO.settings.leave",
);
flow(
  "storage-categories",
  "Свои категории",
  "STO.settings STO.categories STO.categories.new",
  "STO.categories.new|Такое название есть|STO.categories.wrong",
  "STO.categories|Переименовать|STO.categories.edit STO.categories.delete",
  "STO.categories.new|Выйти без сохранения|STO.categories.leave",
);
flow(
  "storage-rules",
  "Забыть ответ о покупке",
  "STO.settings STO.rules STO.rules.forget",
  "STO.rules|Ответов ещё нет|STO.rules.empty",
);
flow(
  "storage-reminders",
  "Напоминания о продуктах",
  "H1.storage STO.menu STO.recipes",
  "H1.storage|Разобрать покупки|STO.receipts",
  "H1.storage|Список покупок|STO.buy",
  "H1.storage|Проверить, осталось ли|H1.storageCheck STO.reminders.check",
  "H1.storage|Настроить|STO.reminders STO.reminders.expiry",
  "STO.reminders|О чеках|STO.reminders.receipts",
  "STO.reminders|О том, что заканчивается|STO.reminders.low",
  "STO.reminders|Отключить|STO.reminders.off",
);
flow(
  "kitchen-loading",
  "Загрузка кухни и настроек",
  "STO.menu.loading STO.recipes.loading STO.recipe.loading STO.settings.loading STO.categories.loading STO.rules.loading STO.join.loading",
  "STO.menu.loading|Сбой|STO.menu.error",
  "STO.menu.loading|Нет сети|STO.menu.offline",
  "STO.recipes.loading|Сбой|STO.recipes.error",
  "STO.recipe.loading|Сбой|STO.recipe.error",
  "STO.settings.loading|Сбой|STO.settings.error",
  "STO.categories.loading|Сбой|STO.categories.error",
  "STO.rules.loading|Сбой|STO.rules.error",
  "STO.join.loading|Сбой|STO.join.error",
);
section("Личные дела", "tasks");
flow(
  "errands-first",
  "Включить раздел и записать первое дело",
  "C1.personal PER.home.empty PER.new PER.new.filled PER.new.saved",
  "PER.home.empty|Список уже есть|PER.ai",
  "PER.new|Названия нет|PER.new.wrong",
  "PER.new.filled|Выйти без сохранения|PER.new.leave",
);
flow(
  "errands-new",
  "Добавить дело",
  "PER.home PER.new PER.new.filled PER.new.saved",
  "PER.new.filled|Метки|PER.new.labels PER.labelNew",
  "PER.new.filled|Когда|PER.new.when PER.new.time",
  "PER.new.filled|Просто занимает время|PER.new.busy",
  "PER.new.filled|Кто делает|PER.new.who",
  "PER.new.who|Друзей нет|PER.new.whoNone PROFILE.friends",
  "PER.new.filled|Важность|PER.new.importance",
  "PER.new.filled|Чек-лист|PER.new.steps",
  "PER.new|Взять из шаблона|PER.templates",
);
flow(
  "errands-repeat",
  "Настроить повтор",
  "PER.new.filled PER.repeat",
  "PER.new.filled|Не повторяется|PER.repeat.none",
  "PER.repeat|По месяцам|PER.repeat.month",
  "PER.repeat|От выполнения|PER.repeat.after",
  "PER.repeat|До какой даты|PER.repeat.end",
);
flow(
  "errands-today",
  "Сделать дела на сегодня",
  "PER.home PER.today PER.today.done",
  "PER.today|Чек-лист не закончен|PER.today.steps",
  "PER.today.done|Всё сделано|PER.today.allDone",
  "PER.today|Дел нет|PER.today.none",
);
flow(
  "errands-plans",
  "Посмотреть планы",
  "PER.home PER.plans PER.plans.ask PER.plans.done",
  "PER.plans|Дел нет|PER.plans.none",
);
flow(
  "errands-label",
  "Дела одной метки",
  "PER.home PER.label PER.label.ask PER.label.done",
  "PER.label|Что сделать с меткой|PER.label.menu PER.labelEdit",
  "PER.label.menu|Удалить|PER.label.delete",
  "PER.label|Дел нет|PER.label.none",
  "PER.home|Без метки|PER.unlabelled",
  "PER.home|Новая метка|PER.labelNew PER.labelNew.filled",
  "PER.labelNew|Такая уже есть|PER.labelNew.wrong",
);
flow(
  "errands-search",
  "Найти дело",
  "PER.home PER.search PER.search.found",
  "PER.search|Не нашлось|PER.search.none",
  "PER.search|Важные|PER.important",
  "PER.search|Повторяются|PER.repeating",
  "PER.search|Сделанные|PER.done PER.errand.done PER.errand.reopen",
  "PER.search|Ничего не сделано|PER.done.empty",
);
flow(
  "errands-errand",
  "Открыть дело",
  "PER.label PER.errand PER.errand.ask",
  "PER.errand|Новый пункт|PER.errand.step",
  "PER.errand|Метки|PER.errand.labels",
  "PER.errand|Когда|PER.errand.when",
  "PER.errand|Просто занимает время|PER.errand.busy PER.errand.hours",
  "PER.errand|Важность|PER.errand.importance",
  "PER.errand|Что сделать с делом|PER.errand.menu PER.errand.edit PER.errand.leave",
  "PER.errand.menu|Сохранить как шаблон|PER.errand.kept",
  "PER.errand.menu|Пропустить этот раз|PER.errand.skipped",
  "PER.errand.menu|Удалить|PER.errand.delete",
);
flow(
  "errands-templates",
  "Шаблоны",
  "PER.new PER.templates PER.new.steps",
  "PER.templates|Убрать лишние|PER.templates.clean PER.templates.delete",
  "PER.templates|Шаблонов нет|PER.templates.empty",
);
flow(
  "errands-give",
  "Поручить дело другу",
  "PER.errand PER.errand.who PER.errand.waiting PER.errand.given",
  "PER.errand.waiting|Друг не может|PER.errand.declined",
  "PER.errand.waiting|В поручениях|PER.given.waiting",
  "PER.errand.waiting|Друзей нет|PER.given.alone PROFILE.friends",
);
flow(
  "errands-asked",
  "Ответить на поручение",
  "PER.home PER.given PER.given.taken PER.errand.accepted",
  "PER.given|Открыть дело|PER.errand.asked",
  "PER.errand.accepted|Отказаться потом|PER.errand.back",
  "PER.given|Не могу|PER.given.empty",
);
flow(
  "errands-reminders",
  "Напоминания о делах",
  "H1.personal PER.errand",
  "H1.personal|Друг поручил дело|PER.given",
  "H1.personal|Настроить|PER.settings PER.settings.off",
);
flow(
  "errands-ai",
  "Перенести список через ИИ",
  "PER.settings PER.ai PER.ai.copied PER.ai.checking PER.ai.found PER.ai.saved",
  "PER.ai|Не скопировалось|PER.ai.copyFailed",
  "PER.ai.copied|Вставить текст|PER.ai.paste",
  "PER.ai.checking|Ответ не подошёл|PER.ai.wrong",
  "PER.ai.found|Выйти без сохранения|PER.ai.leave",
);
flow(
  "errands-loading",
  "Загрузка личных дел",
  "PER.home.loading PER.today.loading PER.plans.loading PER.label.loading PER.errand.loading PER.given.loading",
  "PER.home.loading|Сбой|PER.home.error",
  "PER.home.loading|Нет сети|PER.home.offline",
  "PER.today.loading|Сбой|PER.today.error",
  "PER.plans.loading|Сбой|PER.plans.error",
  "PER.label.loading|Сбой|PER.label.error",
  "PER.errand.loading|Сбой|PER.errand.error",
  "PER.given.loading|Сбой|PER.given.error",
);
section("План дня", "calendar");
flow(
  "plan-day",
  "Прожить день по плану",
  "H1.plan PLAN.day PLAN.day.steps PLAN.day.done",
  "H1.plan|Дело скоро|H1.planSoon STO.menu",
  "H1.plan|Осталось одно дело|H1.rest",
  "PLAN.day|Вчерашнее не отмечено|PLAN.day.question",
  "PLAN.day|Другой день|PLAN.day.other",
  "PLAN.day.other|Свободный день|PLAN.day.empty",
  "PLAN.day.other|Прошедший день|PLAN.day.over",
  "PLAN.day.other|Длинные названия и ночь|PLAN.day.long",
  "PLAN.day|Загрузка|PLAN.day.loading PLAN.day.error",
  "PLAN.day|Нет сети|PLAN.day.offline",
);
flow(
  "plan-arrange",
  "Разложить дела по часам",
  "PLAN.day PLAN.draft PLAN.day.placed",
  "PLAN.draft|Убрать лишнее|PLAN.draft.without",
  "PLAN.draft|Поместилось не всё|PLAN.draft.left",
  "PLAN.draft|Времени нет|PLAN.draft.none",
);
flow(
  "plan-item",
  "Изменить дело в плане",
  "PLAN.day PLAN.item PLAN.edit",
  "PLAN.day|Дело раздела|PLAN.item.section PLAN.edit.time",
  "PLAN.day|Дело без времени|PLAN.edit.free",
  "PLAN.day|Просто занимает время|PLAN.item.work PER.errand.busy",
  "PLAN.day|Сделано по ошибке|PLAN.item.done",
  "PLAN.day|Ужин из меню|PLAN.item.dinner PLAN.item.step",
);
flow(
  "plan-hand",
  "Передать дело другу",
  "PLAN.item PLAN.item.hand PLAN.item.handed",
  "PLAN.item.handed|Друг отказался|PLAN.item.declined",
);
flow(
  "plan-asked",
  "Получить дело от друга",
  "PLAN.day.asked PLAN.item.asked",
  "PLAN.item.asked|Отказаться|PLAN.item.refuse",
);
flow(
  "plan-new",
  "Добавить дело в план",
  "PLAN.day PER.new PER.new.filled",
  "PLAN.day|Свободное время|PLAN.slot PLAN.slot.later PLAN.day.placed",
  "PLAN.slot|Точное время|PLAN.slot.time",
  "PLAN.slot|Ничего не ждёт|PLAN.slot.none PER.new.filled",
  "PLAN.day|Фильм из киносписка|W3.wanted W3.plan W3.planned",
);
flow(
  "plan-calendar",
  "Посмотреть месяц и неделю",
  "PLAN.calendar PLAN.calendar.week",
  "PLAN.calendar|Загрузка|PLAN.calendar.loading PLAN.calendar.error",
);
flow(
  "plan-someday",
  "Дела без дня",
  "PLAN.someday PLAN.item",
  "PLAN.someday|Пусто|PLAN.someday.empty",
  "PLAN.someday|Загрузка|PLAN.someday.loading PLAN.someday.error",
);
flow(
  "plan-settings",
  "Настроить план",
  "PLAN.settings PLAN.settings.saved",
  "PLAN.settings|Часы заданы неверно|PLAN.settings.wrong",
  "PLAN.settings|Друзей нет|PLAN.settings.alone PROFILE.friends",
  "PLAN.settings|Загрузка|PLAN.settings.loading PLAN.settings.error",
);
section("Система", "monitor");
flow(
  "install",
  "Установить приложение",
  "PROFILE.root PROFILE.root.installed",
  "PROFILE.root|iPhone|PROFILE.root.ios",
  "PROFILE.root|Android без окна установки|PROFILE.root.android",
  "PROFILE.root|Компьютер без окна установки|PROFILE.root.computer",
);
flow(
  "update",
  "Обновить приложение",
  "H1.update H1",
);
flow(
  "sync",
  "Синхронизация",
  "T5.offline T5.complete",
  "T5.offline|Сбой|T5.error",
  "T5.offline|Запись старше 48 ч|TRAIN.today.expired",
  "T5.offline|Выйти из аккаунта|PROFILE.root.unsynced",
);
flow(
  "lost",
  "Неизвестный адрес",
  "PWA.lost.unknown H1",
);
flow(
  "crash",
  "Экран сломался",
  "H1.crash H1",
  "H1.crash|В разделе|PWA.crash.section",
  "H1.crash|Нет сети|PWA.crash.offline",
  "H1.crash|Сломалась рамка сайта|A1.crash",
);
