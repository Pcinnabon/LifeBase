const groups = {
  root: "Профиль|long Длинное имя|photo Своя фотография|loading Загрузка|error Ошибка загрузки|offline Без сети|signout Выход|unsynced Остались изменения|exitError Ошибка выхода|ios Установка на iPhone|android Установка на Android|computer Установка на компьютере|installed Приложение установлено",
  data: "Личные данные|name Изменение имени|saving Сохранение|invalid Пустое имя|nick Проверка ника|format Неверный формат|taken Ник занят|reserved Зарезервирован|free Ник свободен|confirm Подтвердить новый ник|locked Ограничение 30 дней|leave Сохранить изменения?|error Ошибка сохранения|offline Данные без сети",
  avatar:
    "Аватар|choose Примерка|crop Кадрирование|upload Сохранение фото|photo Своё фото|discard Сохранить изменения?|invalid Неверный файл|error Ошибка загрузки|offline Фото без сети",
  ui: "Настройки интерфейса|light Выбор светлой темы|dark Выбор тёмной темы|zone Часовой пояс|search Поиск города|empty Ничего не найдено|device Пояс устройства|manual Пояс недоступен|saved Новый пояс|error Не удалось применить|offline Настройки без сети",
  invite:
    "Пригласить в LifeBase|empty Первое приглашение|pending Создание|link Новая ссылка|revoke Отзыв|revoked Отозвано|limit Лимит|error Ошибка создания|offline Приглашения без сети",
  account:
    "Аккаунт|expand Удаление|invalid Неверная почта|ready Почта совпадает|pending Обработка|error Ошибка удаления|offline Аккаунт без сети",
  about:
    "О приложении|tmdb TMDB|offline Версия без сети",
  feedback:
    "Обратная связь|idea Идея|pending Отправка|sent Сообщение отправлено|photo Фото не подошло|limit Лимит на сегодня|error Сообщение не отправлено|leave Отправить сообщение?|offline Обратная связь без сети",
  reminders:
    "Все напоминания|off Одно отключено|daily Каждый день|weekly Раз в неделю|date Неверная дата|event Пока что-то ждёт|since Заготовка: срок после события|error Изменение не сохранено|empty Напоминаний пока нет|loading Загрузка напоминаний|failed Напоминания не загрузились|offline Напоминания без сети|saved Новая частота",
  assistants:
    "Нейросеть подключена|first Ещё не подключена|new Только что подключена|byKey Подключена по ключу|another Подключить другую|key Новый ключ|replace Ключ вместо прежней|creating Создаём ключ|keyError Ключ не создан|ready Инструкция с ключом|copied Инструкция скопирована|manual Не получилось скопировать|log Все изменения|disconnect Отключить?|disconnectError Не получилось отключить|off Отключена|loading Загрузка нейросети|failed Нейросеть не загрузилась|offline Нейросеть без сети",
  connect:
    "Подключить нейросеть?|closed Доступ ещё не открыт|program Просит программа|replace Заменит прежнюю|pending Подключаем|error Ответ не отправлен|wrong Подключить не получится|failed Запрос не проверен|offline Подключение без сети",
  friends:
    "Друзья|accepted Запрос принят|declined Запрос отклонён|remove Убрать из друзей?|removed Больше не друзья|empty Друзей пока нет|add Добавить друга|asked Запрос отправлен|found Человек найден|mutual Уже хочет дружить|already Уже в друзьях|self Свой никнейм|nobody Никого не нашлось|often Слишком много поисков|limit Друзей слишком много|error Не получилось|loading Загрузка друзей|failed Друзья не загрузились|offline Друзья без сети|menu Запрос в меню профиля|pick Заготовка: кому поручить|pickNone Заготовка: друзей нет|several Несколько запросов|gone Запрос пропал после отказа|again Запросов слишком много",
};
const profileStates = Object.entries(groups).flatMap(([group, list]) =>
  list.split("|").map((item, i) => {
    const [state, ...rest] = item.split(" ");
    const base = group === "invite" ? "P11" : "PROFILE." + group;
    return {
      group,
      base,
      state: i ? state : "main",
      title: i ? rest.join(" ") : item,
      id: base + (i ? "." + state : ""),
    };
  }),
);
const tabs = profileStates.map(({ title, id }, i) => [
  title,
  id + " · " + title,
  15,
  "M" + i,
  "DLight",
  "DDark",
]);
document.documentElement.dataset.states = tabs.length;
globalThis.registerFlowTabs?.('profile', tabs);
