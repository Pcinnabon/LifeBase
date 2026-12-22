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
  "login",
  "Первый вход",
  "A1 A1.loading ON.start",
  "A1|Сменить язык|A1.language",
  "A1.loading|Отмена|A1.cancel",
  "A1.loading|Доступ закрыт|A1.denied",
);
flow(
  "return",
  "Повторный вход",
  "A1.return A1.loading H1",
  "A1.return|Сессия истекла|A1.session A1",
);
flow(
  "login-errors",
  "Проблемы со входом",
  "A1 A1.loading A1.error",
  "A1|Нет сети|A1.offline",
);
flow("legal", "Документы", "A1 AUTH.privacy", "A1|Условия|AUTH.terms");
flow(
  "invite",
  "Вход по приглашению",
  "A4 A4.list A4.accepted W2",
  "A4|В LifeBase|A4.app ON.invite",
  "A4|Ссылка истекла|A4.invalid",
);
section("Онбординг", "spark");
flow(
  "start",
  "Настроить профиль",
  "ON.start ON.name ON.check ON.free ON.theme ON.sections ON.selected ON.saving ON.done H1.first",
  "ON.start|По приглашению|ON.invite ON.name",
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
  "H1|Взвеситься|H1.weight",
);
flow(
  "film",
  "Фильм и оценка",
  "H1 H1.movies H1.film",
  "H1.movies|Оценить|H1.rating",
);
flow(
  "incoming",
  "Принять приглашение",
  "H2 H1.invite H1.accepted W2",
  "H1.invite|Истекло|H1.expired",
);
flow(
  "order",
  "Порядок карточек",
  "H1 HOME.order HOME.drag HOME.saved",
  "HOME.drag|Ошибка|HOME.failed",
);
flow(
  "loading",
  "Загрузка главной",
  "H1.loading H1",
  "H1.loading|Ошибка|H1.error",
  "H1.loading|Нет сети|H1.offline",
);
section("Разделы", "grid");
flow(
  "catalog",
  "Каталог разделов",
  "C1.empty",
  "C1.empty|Включить тренировки|TRAIN.today.empty",
  "C1.empty|Включить фильмы|W1.empty",
  "C1.empty|Включить здоровье|Z.weight.empty",
);
flow(
  "open-sections",
  "Открыть раздел",
  "C1.all",
  "C1.all|Тренировки|TRAIN.today",
  "C1.all|Фильмы · несколько списков|W1",
  "C1.all|Фильмы · один список|W2",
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
  "C1.all|⋯ Фильмы|SEC.movieOff",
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
  "SEC.error|Повторить|Z.weight.empty",
  "C1|Нет сети|SEC.offline",
  "SEC.offline|Повторить после подключения|Z.weight.empty",
);
section("Профиль", "user");
flow(
  "name",
  "Изменить имя",
  "PROFILE.root PROFILE.data PROFILE.data.name PROFILE.root.long",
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
  "PROFILE.data.name PROFILE.data.error",
  "PROFILE.data.name|Нет сети|PROFILE.data.offline",
);
flow(
  "avatar",
  "Заменить аватар",
  "PROFILE.avatar PROFILE.avatar.choose PROFILE.avatar.crop PROFILE.avatar.upload PROFILE.avatar.photo PROFILE.root.photo",
  "PROFILE.avatar.crop|Отменить|PROFILE.avatar.discard",
  "PROFILE.avatar.choose|Файл не подходит|PROFILE.avatar.invalid",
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
  "PROFILE.account PROFILE.account.expand PROFILE.account.ready PROFILE.account.pending",
  "PROFILE.account.expand|Ошибка ввода|PROFILE.account.invalid",
  "PROFILE.account.ready|Сбой|PROFILE.account.error",
  "PROFILE.account.ready|Нет сети|PROFILE.account.offline",
);
flow(
  "about",
  "О приложении",
  "PROFILE.root PROFILE.about PROFILE.about.versions",
  "PROFILE.about|Политика|PROFILE.about.privacy",
  "PROFILE.about|Источник данных|PROFILE.about.tmdb",
  "PROFILE.about|Нет сети|PROFILE.about.offline",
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
  "PROFILE.root PROFILE.root.signout A1.return",
  "PROFILE.root|Остались изменения|PROFILE.root.unsynced",
  "PROFILE.root.signout|Сбой|PROFILE.root.exitError",
);
section("Киносписок", "film");
flow(
  "first-list",
  "Создать первый список",
  "W1.empty SHARE.list.new W2.empty",
  "W1.empty|По приглашению|SHARE.invite.accept W2",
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
  "W2.loading|Сбой|W2.error",
  "W2.loading|Нет сети|W2.offline",
);
flow(
  "search",
  "Поиск и фильтры",
  "W2 W2.search WL.filters WL.filters.selected W2.filtered",
  "W2.search|Ничего не найдено|W2.none",
  "WL.filters|Сортировка|WL.filters.sort",
  "WL.filters.selected|Нет совпадений|WL.filters.empty",
  "WL.filters|Участник|W2.byMember",
);
flow(
  "details",
  "Карточка фильма",
  "W2 W3",
  "W2|Сериал|W3.series",
  "W2|Нет постера|W3.missing",
  "W2|Запись удалена|W3.gone",
  "W2|Ошибка|W3.error",
  "W2|Нет сети|W3.offline",
);
flow(
  "add",
  "Добавить фильм",
  "W2.empty TITLE.add TITLE.add.loading TITLE.add.preview TITLE.add.saved",
  "TITLE.add|Вручную|TITLE.add.manual TITLE.add.invalid",
  "TITLE.add.loading|Уже в списке|TITLE.add.duplicate",
  "TITLE.add.loading|Нет результатов|TITLE.add.empty",
  "TITLE.add.loading|Сбой|TITLE.add.error",
);
flow(
  "edit",
  "Изменить или удалить",
  "W3 TITLE.edit TITLE.edit.done",
  "TITLE.edit|Ошибка|TITLE.edit.error",
  "W3|Удалить|TITLE.delete W2",
);
flow(
  "rate",
  "Быстрая оценка",
  "W2 TITLE.rate TITLE.rate.chosen TITLE.rate.next TITLE.rate.last TITLE.rate.done",
  "TITLE.rate.next|Исправить|TITLE.rate.correct",
  "TITLE.rate|Пропустить|TITLE.rate.skipped",
  "TITLE.rate|Ошибка|TITLE.rate.error",
  "W2|Очередь пуста|TITLE.rate.empty",
);
flow(
  "scores",
  "Оценки зрителей",
  "W3 TITLE.rate.group",
  "W3|Моя оценка|TITLE.rate.single",
);
flow(
  "settings",
  "Управление списком",
  "W2 SHARE.list SHARE.list.delete W1",
  "W1|Лимит списков|SHARE.list.limit",
  "W2|Не владелец|SHARE.list.member",
);
flow(
  "people",
  "Участники и владелец",
  "SHARE.list SHARE.people SHARE.people.owner SHARE.people.member",
  "SHARE.people|Исключить|SHARE.people.remove",
);
flow(
  "share",
  "Пригласить в список",
  "SHARE.list SHARE.invite SHARE.invite.link SHARE.invite.copied SHARE.invite.accept",
  "SHARE.invite|Отозвать|SHARE.invite.revoke SHARE.invite.revoked",
  "SHARE.invite.copied|Ссылка истекла|SHARE.invite.expired",
);
flow(
  "labels",
  "Метки",
  "SHARE.list SHARE.labels SHARE.labels.new",
  "SHARE.labels|Изменить|SHARE.labels.edit SHARE.labels.delete",
  "SHARE.labels.new|Повтор|SHARE.labels.duplicate",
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
  "TRAIN.today T5.warmup T5 T5.complete TRAIN.result",
  "TRAIN.today|Вне расписания|TRAIN.today.extra",
  "TRAIN.today|Пропуск|TRAIN.today.miss",
  "TRAIN.today|Нет занятий|TRAIN.today.empty PROG.new",
  "T5|Заметка|T5.note",
  "T5|Нет сети|T5.offline",
);
flow(
  "timer",
  "Таймер отдыха",
  "T5 TRAIN.timer TRAIN.timer.done T5.complete",
  "TRAIN.timer|Вернуться|TRAIN.timer.return",
  "TRAIN.timer|Пауза|TRAIN.timer.paused",
  "TRAIN.timer|Добавить время|TRAIN.timer.more",
);
flow(
  "exercise",
  "Упражнение на время",
  "T5 TRAIN.timer.exercise TRAIN.timer.side TRAIN.timer.right",
);
flow(
  "practice",
  "Выполнить практику",
  "TRAIN.practice TRAIN.practice.full TRAIN.practice.timer TRAIN.result.routine",
  "TRAIN.practice|Короткая версия|TRAIN.practice.short",
);
flow(
  "result",
  "Итог занятия",
  "T5.complete TRAIN.result TRAIN.result.delete",
  "T5.complete|Завершить раньше|T5.finish TRAIN.result.partial",
  "T5.complete|Конец дня|TRAIN.result.midnight",
);
flow(
  "program",
  "Добавить программу",
  "PROG.list.empty PROG.new PROG.new.samples PROG.card.days PROG.list",
  "PROG.new|Из файла|PROG.new.file PROG.new.invalid",
);
flow(
  "routine",
  "Настроить практику",
  "PROG.list PROG.card.practice PROG.practice.edit PROG.practice.item",
  "PROG.practice.edit|Короткая версия|PROG.practice.short",
  "PROG.list|Новая практика|PROG.new PROG.practice",
);
flow(
  "days",
  "Изменить расписание",
  "PROG.list PROG.card PROG.card.days PROG.list",
  "PROG.list|Практика|PROG.card.practice PROG.card.daily",
  "PROG.card|Скачать|PROG.card.export",
);
flow(
  "editor",
  "Редактор программы",
  "PROG.card PROG.edit PROG.edit.phase PROG.edit.day PROG.edit.load",
  "PROG.edit|Предупреждение|PROG.edit.warning",
  "PROG.edit.load|Ошибка|PROG.edit.invalid",
  "PROG.edit|Выйти|PROG.confirm",
);
flow(
  "archive",
  "Архив программ",
  "PROG.card PROG.archive.confirm PROG.archive PROG.archive.item PROG.archive.delete",
  "PROG.archive|Нет программ|PROG.archive.empty",
);
flow(
  "calendar",
  "День в календаре",
  "CAL.day CAL.day.detail",
  "CAL.day|Будущая дата|CAL.day.future",
  "CAL.day|Пропуск|CAL.day.missed TRAIN.today.miss",
  "CAL.day|Загрузка|CAL.day.loading CAL.day.error",
);
flow(
  "bulk",
  "Отметить пропуски",
  "CAL.day CAL.bulk CAL.bulk.confirm CAL.bulk.saved",
  "CAL.bulk|Снять отметки|CAL.bulk.clear",
);
flow(
  "shift",
  "Сдвинуть план",
  "CAL.shift CAL.shift.saved",
  "CAL.shift|История|CAL.shift.history",
  "CAL.shift|Вперёд|CAL.shift.forward",
  "CAL.shift|После перерыва|CAL.shift.break CAL.shift.breakSaved",
);
flow(
  "stats",
  "Статистика",
  "CAL.stats CAL.stats.reasons",
  "CAL.stats|Нет данных|CAL.stats.empty",
  "CAL.stats|Загрузка|CAL.stats.loading CAL.stats.error",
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
  "Z.weight.empty SEC.pending Z.weight.first",
  "Z.weight.empty|Неверный вес|Z.weight.invalid",
  "SEC.pending|Ошибка сохранения|SEC.retry",
  "SEC.retry|Повторить|SEC.pending Z.weight.first",
);
flow(
  "replace-weight",
  "Изменить вес за сегодня",
  "Z.weight Z.weight.exists Z.weight.saved",
  "Z.weight.exists|Отмена|Z.weight",
  "Z.weight|Неверный вес|Z.weight.invalid",
);
flow(
  "before",
  "Вес перед занятием",
  "TRAIN.today Z.weight.before T5.warmup",
  "TRAIN.today|С главной|H1 Z.weight.today",
);
flow(
  "goal",
  "Установить цель",
  "Z.history.noGoal Z.goal Z.history",
  "Z.goal|Убрать цель|Z.goal.none",
);
flow(
  "history",
  "История веса",
  "Z.history Z.history.edit Z.history.delete",
  "Z.history|Другой день|Z.history.add",
);
flow(
  "health-loading",
  "Загрузка раздела",
  "Z.weight.loading Z.weight",
  "Z.weight.loading|Сбой|Z.weight.error",
  "Z.weight.loading|Нет сети|Z.weight.offline",
);
section("Система", "monitor");
flow(
  "install",
  "Установить приложение",
  "PWA.install PWA.install.ready H1",
  "H1|Для таймера|PWA.install.permission",
  "PWA.install|iPhone|PWA.install.ios",
  "PWA.install.permission|Отказ|PWA.install.denied",
);
flow("update", "Обновить приложение", "PWA.update PWA.update.wait");
flow(
  "sync",
  "Синхронизация",
  "PWA.sync PWA.sync.busy PWA.sync.done",
  "PWA.sync|Выйти|PWA.sync.logout",
  "PWA.sync|Только чтение|PWA.sync.read",
  "PWA.sync.busy|Сбой|PWA.sync.error",
  "PWA.sync.busy|Запись старше 48 ч|PWA.sync.expired",
);
flow(
  "lost",
  "Восстановить доступ",
  "PWA.lost H1",
  "PWA.lost|Неизвестный адрес|PWA.lost.unknown",
  "PWA.lost|Войти|PWA.lost.auth",
  "PWA.lost|Нет сети|PWA.lost.offline",
);
