const data = {
  ru: {
    headline: "Всё своё — в одном месте",
    films: "Общие списки фильмов с друзьями",
    sport: "Тренировки по своему плану",
    weight: "Вес и здоровье",
    agree: "Продолжая, вы соглашаетесь с политикой конфиденциальности",
    retry: "Попробовать снова",
    other: "Войти другим аккаунтом",
    hint: "Можно выбрать несколько разделов или оставить выбор на потом. При первом открытии каждого раздела предложим его настроить.",
    later:
      "Разделы можно включить позже на вкладке «Разделы».",
    saving: "Сохранение…",
    system: "Системная",
    start: "Вернуться к приветствию",
    invited: "Войдите, чтобы посмотреть приглашение",
    settings: "Настройки тренировок",
    order: "Порядок программ",
    drag: "Потяните за значок слева или нажмите стрелку. Порядок сохранится на следующие дни.",
    up: "Поднять",
    down: "Опустить",
    hintOrder: "Начните любую тренировку, и она станет первой.",
    terms: {
      title: "Условия использования",
      updated: "Редакция от {{date}}",
      intro: "Это простые правила LifeBase. Пользуясь сайтом, вы их принимаете.",
      about: {
        title: "Что такое LifeBase",
        text: "Личный некоммерческий проект для друзей и семьи: общие списки фильмов, тренировки и вес. Он бесплатный и без рекламы.",
      },
      access: {
        title: "Кто может пользоваться",
        text: "Для входа нужны приглашение и аккаунт Google. LifeBase не предназначен для детей младше 16 лет.",
      },
      account: {
        title: "Ваш аккаунт",
        text: "Аккаунтом пользуетесь только вы, не передавайте доступ другим. Удалить аккаунт можно в профиле.",
      },
      shared: {
        title: "Общие списки",
        text: "Участники списка видят и меняют общие записи, заметки и метки, а также видят оценки друг друга. Добавляйте только то, чем готовы поделиться.",
      },
      rules: {
        title: "Чего нельзя делать",
        text: "Нарушать закон и права других людей, мешать работе сайта, обходить ограничения доступа и собирать данные автоматически. За это доступ могут закрыть.",
      },
      health: {
        title: "Тренировки и здоровье",
        text: "LifeBase помогает вести записи, но не даёт медицинских советов. Нагрузку выбираете вы. Если сомневаетесь, можно ли вам заниматься, спросите врача.",
      },
      films: {
        title: "Данные о фильмах",
        text: "Описания и постеры предоставляет TMDB. LifeBase использует API TMDB, но не одобрен и не сертифицирован TMDB.",
      },
      data: {
        title: "Ваши данные",
        text: "То, что вы добавляете, остаётся вашим. Что мы храним и кто это видит, описано в политике конфиденциальности.",
      },
      service: {
        title: "Работа сайта",
        text: "Мы делаем резервные копии, но не можем обещать, что сайт всегда доступен и работает без ошибок. Функции могут меняться. Если проект закроется, участников предупредят заранее.",
      },
      changes: {
        title: "Изменения условий",
        text: "Когда условия меняются, меняется и дата редакции вверху. О существенных изменениях участникам сообщают до того, как они вступят в силу.",
      },
      contact: {
        title: "Контакты",
        text: "Вопросы об условиях:",
        notSet: "Контакт для вопросов об условиях на этом сервере пока не указан.",
      },
    },
    privacy: {
      title: "Политика конфиденциальности",
      updated: "Редакция от {{date}}",
      intro:
        "Здесь объяснено, какие персональные данные хранит LifeBase, зачем, кто их видит и что вы можете с ними сделать. LifeBase — небольшой некоммерческий портал для друзей и семьи; присоединиться к нему можно по приглашению.",
      operator: {
        title: "Кто отвечает за данные",
        text: "LifeBase — личный некоммерческий проект. Его оператор определяет, как используются ваши данные, и отвечает за них по закону о защите данных, в том числе по Общему регламенту ЕС о защите данных (GDPR). Связаться с оператором можно по адресу из раздела «Контакты».",
      },
      collected: {
        title: "Что мы храним",
        text: "От Google при входе: ваш email, имя и идентификатор Google-аккаунта. Мы не получаем ваш пароль Google и фото профиля и не имеем доступа к почте, контактам и другим данным Google.\n\nТо, что вводите вы: отображаемое имя, никнейм, язык, тему и аватар (загруженную картинку или встроенную), выбранные разделы и их содержимое, например списки с записями, заметками, метками и оценками, а также созданные вами приглашения.\n\nТехнические данные: ваши сеансы входа (когда начались и закончатся, сайт или приложение); журналы запросов сервера с вашим IP-адресом, запрошенным адресом и временем; кратковременные счётчики запросов, которые хранят IP-адрес только в виде необратимого кода.",
      },
      purposes: {
        title: "Зачем и на каком основании",
        text: "Чтобы работал портал, к которому вы присоединились: чтобы вы могли войти, хранить свои данные и делиться списками с выбранными людьми (GDPR, ст. 6(1)(b), исполнение договорённости с вами). Чтобы портал был защищён и работал: журналы запросов, ограничения против злоупотреблений и резервные копии (ст. 6(1)(f), законный интерес). Мы не используем ваши данные для рекламы, профилирования, аналитики или обучения искусственного интеллекта и никогда их не продаём.",
      },
      visible: {
        title: "Кто что видит",
        text: "Ваш email не видит никто, кроме вас. Участники списка, в котором вы состоите, видят ваше имя, никнейм, аватар, роль и ваши оценки в этом списке; записи, статусы, заметки и метки общего списка принадлежат всем его участникам. Человек, которого вы приглашаете, видит в приглашении ваше имя и никнейм. Личные разделы, например тренировки, видите только вы.",
      },
      storage: {
        title: "Где хранятся",
        text: "На арендованном сервере хостинг-провайдера OVHcloud, в дата-центре в Европейском союзе. Каждый день зашифрованная резервная копия отправляется в хранилище Cloudflare R2 в Европе; хостинг-провайдер также хранит ежедневную копию сервера для восстановления.",
      },
      sharing: {
        title: "Кто ещё их получает",
        text: "Мы не продаём и не передаём ваши данные никому для их собственных целей. OVHcloud хранит для нас сервер и его копии и данные не использует. Cloudflare хранит резервные копии, которые шифруются до отправки с сервера, поэтому прочитать их не может.\n\nGoogle только подтверждает, кто вы, при входе. Когда вы ищете фильм или сериал, сервер отправляет в TMDB (The Movie Database) только текст поиска и язык, ничего о вас. Постеры ваш браузер загружает прямо с сервера изображений TMDB, поэтому TMDB видит ваш IP-адрес, как любой открытый вами сайт.",
      },
      cookies: {
        title: "Cookie и данные на устройстве",
        text: "Портал использует только cookie, нужные, чтобы вы оставались в системе. Отслеживающих и рекламных cookie нет. Приложение также хранит на этом устройстве последние открытые данные, чтобы их можно было читать без сети; при выходе из аккаунта они стираются.",
      },
      retention: {
        title: "Сколько храним",
        text: "Аккаунт и его данные — пока вы не удалите аккаунт.\n\nСписок, которым вы делились, остаётся у других участников, когда вы выходите из него или удаляете аккаунт, но уже без ваших оценок.\n\nЖурналы запросов перезаписываются автоматически по мере поступления новых, обычно в течение нескольких недель. Счётчики запросов — до двух суток. Резервные копии — около трёх месяцев.",
      },
      deletion: {
        title: "Удаление аккаунта",
        text: "Удалить аккаунт можно в профиле. Он удаляется со всеми данными через 30 дней; если до этого войти снова, удаление отменится. Копии в резервных копиях исчезают, когда истекает срок их хранения, примерно через три месяца.",
      },
      rights: {
        title: "Ваши права",
        text: "Большую часть своих данных вы видите и меняете в самом портале, а удалить аккаунт можете в профиле.\n\nЕщё вы можете попросить оператора выдать копию ваших данных, исправить или удалить их, ограничить их использование или возразить против него, а также получить их в машиночитаемом формате: напишите на адрес из раздела «Контакты», ответ придёт в течение месяца. Если вы считаете, что ваши данные обрабатываются незаконно, вы можете пожаловаться в орган по защите данных своей страны.",
      },
      children: {
        title: "Дети",
        text: "LifeBase не предназначен для детей младше 16 лет. Если вам меньше 16, пожалуйста, не регистрируйтесь.",
      },
      changes: {
        title: "Изменения политики",
        text: "Когда политика меняется, меняется и дата редакции вверху. О существенных изменениях участникам сообщают до того, как они вступят в силу.",
      },
      contact: {
        title: "Контакты",
        text: "Вопросы и запросы о ваших данных:",
        notSet: "Контакт для вопросов о данных на этом сервере пока не указан.",
      },
    },
  },
  en: {
    headline: "Everything you love in one place",
    films: "Share watchlists with friends",
    sport: "Workouts on your own plan",
    weight: "Weight and health",
    agree: "By continuing, you agree to the privacy policy",
    retry: "Try again",
    other: "Use another account",
    hint: "Pick several sections or leave this for later. Each section offers setup when you first open it.",
    later: "You can enable sections later under Sections.",
    saving: "Saving…",
    system: "System",
    start: "Back to welcome",
    invited: "Sign in to view your invitation",
    settings: "Workout settings",
    order: "Program order",
    drag: "Drag a row or use the arrows. This order applies every day.",
    up: "Move up",
    down: "Move down",
    hintOrder: "Start any workout to bring it to the top.",
    terms: {
      title: "Terms of use",
      updated: "Last updated: {{date}}",
      intro: "These are the simple rules of LifeBase. By using the site, you accept them.",
      about: {
        title: "What LifeBase is",
        text: "A personal, non-commercial project for friends and family: shared watchlists, workouts and body weight. It is free and has no ads.",
      },
      access: {
        title: "Who can use it",
        text: "You need an invitation and a Google account to sign in. LifeBase is not meant for children under 16.",
      },
      account: {
        title: "Your account",
        text: "Your account is for you alone, so don’t share access to it. You can delete it in your profile.",
      },
      shared: {
        title: "Shared watchlists",
        text: "Members of a watchlist see and change its entries, notes and labels, and see each other’s ratings. Add only what you are happy to share.",
      },
      rules: {
        title: "What is not allowed",
        text: "Breaking the law or other people’s rights, disrupting the site, getting around access limits and collecting data automatically. Access may be closed for this.",
      },
      health: {
        title: "Workouts and health",
        text: "LifeBase helps you keep records but gives no medical advice. You choose how hard to train. If you are not sure exercise is safe for you, ask a doctor.",
      },
      films: {
        title: "Film data",
        text: "Descriptions and posters come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.",
      },
      data: {
        title: "Your data",
        text: "What you add stays yours. The privacy policy explains what we store and who can see it.",
      },
      service: {
        title: "How the site works",
        text: "We make backups, but we can’t promise that the site is always available and free of errors. Features may change. If the project closes, members are told in advance.",
      },
      changes: {
        title: "Changes to these terms",
        text: "When these terms change, the date at the top changes too. Members are told about significant changes before they take effect.",
      },
      contact: {
        title: "Contact",
        text: "Questions about these terms:",
        notSet: "The contact for questions about the terms is not set on this server yet.",
      },
    },
    privacy: {
      title: "Privacy policy",
      updated: "Last updated: {{date}}",
      intro:
        "This policy explains what personal data LifeBase keeps, why, who can see it and what you can do about it. LifeBase is a small non-commercial portal for friends and family; people join it by invitation.",
      operator: {
        title: "Who is responsible",
        text: "LifeBase is a personal, non-commercial project. Its operator decides how your data is used and is responsible for it under data protection law, including the EU General Data Protection Regulation (GDPR). You can reach the operator at the address in the “Contact” section.",
      },
      collected: {
        title: "What we store",
        text: "From Google, when you sign in: your email address, name and Google account identifier. We do not receive your Google password or profile photo and get no access to your mail, contacts or any other Google data.\n\nWhat you enter: your display name, username, language, theme and avatar (a picture you upload or a built-in one), the sections you use and their content, such as watchlists with their entries, notes, labels and ratings, and the invitations you create.\n\nTechnical data: your sign-in sessions (when they started and end, website or app); the server's request logs with your IP address, the address requested and the time; short-lived request counters that keep your IP address only as an irreversible code.",
      },
      purposes: {
        title: "Why, and on what basis",
        text: "To provide the portal you joined: to sign you in, keep your data and share lists with the people you choose (GDPR Art. 6(1)(b), performing our agreement with you). To keep the portal secure and working: request logs, limits against abuse and backups (Art. 6(1)(f), legitimate interest). We do not use your data for advertising, profiling, analytics or training artificial intelligence, and we never sell it.",
      },
      visible: {
        title: "Who can see what",
        text: "Nobody else ever sees your email address. Members of a watchlist you belong to see your display name, username, avatar, role and your ratings in that watchlist; the entries, statuses, notes and labels of a shared watchlist belong to all its members. A person you invite sees your name and username on the invitation. Your personal sections, such as workouts, are visible only to you.",
      },
      storage: {
        title: "Where it is kept",
        text: "On a rented server of the hosting provider OVHcloud, in a data centre in the European Union. Every day an encrypted backup is sent to Cloudflare R2 storage in Europe; the hosting provider also keeps a daily copy of the server for recovery.",
      },
      sharing: {
        title: "Who else gets it",
        text: "We do not sell or pass your data to anyone for their own use. OVHcloud stores the server and its copies for us and does not use the data. Cloudflare stores the backups, which are encrypted before they leave the server, so it cannot read them.\n\nGoogle only confirms who you are when you sign in. When you search for a movie or a show, the server sends TMDB (The Movie Database) only the search text and the language, nothing about you. Your browser loads posters directly from TMDB's image server, so TMDB sees your IP address, as any website you open does.",
      },
      cookies: {
        title: "Cookies and data on the device",
        text: "The portal uses only the cookies needed to keep you signed in. There are no tracking or advertising cookies. The app also keeps the data you opened last on this device, so you can read it without a network; it is erased when you sign out.",
      },
      retention: {
        title: "How long we keep it",
        text: "Your account and its data: until you delete the account.\n\nA watchlist you shared stays with its other members when you leave it or delete your account, without your ratings.\n\nRequest logs: overwritten automatically as new ones arrive, usually within a few weeks. Request counters: up to two days. Backups: about three months.",
      },
      deletion: {
        title: "Deleting your account",
        text: "You can delete your account in the profile. It is deleted with all its data 30 days later; signing in before then cancels the deletion. Copies in backups disappear when those backups expire, within about three months.",
      },
      rights: {
        title: "Your rights",
        text: "You can see and change most of your data in the portal itself and delete your account in the profile.\n\nYou may also ask the operator for a copy of your data, to correct or delete it, to restrict or object to its use, or to receive it in a machine-readable format: write to the address in the “Contact” section, and you will get an answer within one month. If you believe your data is handled unlawfully, you can complain to the data protection authority of your country.",
      },
      children: {
        title: "Children",
        text: "LifeBase is not meant for children under 16. If you are under 16, please do not sign up.",
      },
      changes: {
        title: "Changes to this policy",
        text: "When this policy changes, the date at the top changes too. Members are told about significant changes before they take effect.",
      },
      contact: {
        title: "Contact",
        text: "Questions and requests about your data:",
        notSet:
          "The contact for privacy questions is not set on this server yet.",
      },
    },
  },
  light: [
    '<svg width="300" height="225" viewBox="0 0 240 180" aria-hidden="true"><g transform="translate(240 0) scale(-1 1)"><path d="M90 152V46q0-4 4-4h52q4 0 4 4v106M150 42l25-8q4-1.2 4 3v124q0 4-4 3l-25-10M168.6 100a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0zM30 152h60M190 152h20M44 130h26l-3 19q-.5 3-3.5 3h-13q-3 0-3.5-3z" fill="none" stroke="#101114" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path d="M57 130c-1-12 3-20 11-25M57 130c-4-8-10-12-18-11" fill="none" stroke="#6FB024" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.55" d="M110 59.7q0.945 5.3549999999999995 6.3 6.3q-5.3549999999999995 0.945 -6.3 6.3q-0.945 -5.3549999999999995 -6.3 -6.3q5.3549999999999995 -0.945 6.3 -6.3z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.85" d="M134 81.8q0.63 3.57 4.2 4.2q-3.57 0.63 -4.2 4.2q-0.63 -3.57 -4.2 -4.2q3.57 -0.63 4.2 -4.2z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.2" d="M106 100.15q0.5775 3.2725000000000004 3.8500000000000005 3.8500000000000005q-3.2725000000000004 0.5775 -3.8500000000000005 3.8500000000000005q-0.5775 -3.2725000000000004 -3.8500000000000005 -3.8500000000000005q3.2725000000000004 -0.5775 3.8500000000000005 -3.8500000000000005z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:1" d="M130 118.4q0.8400000000000001 4.760000000000001 5.6000000000000005 5.6000000000000005q-4.760000000000001 0.8400000000000001 -5.6000000000000005 5.6000000000000005q-0.8400000000000001 -4.760000000000001 -5.6000000000000005 -5.6000000000000005q4.760000000000001 -0.8400000000000001 5.6000000000000005 -5.6000000000000005z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.45" d="M122.4 62a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:1.2" d="M110.4 132a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z" fill="none" stroke="#E09A00" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M5.6 10.5h12.8a1.6 1.6 0 0 1 1.6 1.6v6.3a1.6 1.6 0 0 1 -1.6 1.6h-12.8a1.6 1.6 0 0 1 -1.6 -1.6v-6.3a1.6 1.6 0 0 1 1.6 -1.6zM4.6 6.7l13.6-3.1a1.3 1.3 0 0 1 1.6 1l.5 2.1-15.9 3.6-.5-2.1a1.3 1.3 0 0 1 .7-1.5zM9 5.6l1.8 3M13.6 4.6l1.8 3" fill="none" stroke="#101114" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M5.6 7h0.7999999999999998a1.1 1.1 0 0 1 1.1 1.1v7.8a1.1 1.1 0 0 1 -1.1 1.1h-0.7999999999999998a1.1 1.1 0 0 1 -1.1 -1.1v-7.8a1.1 1.1 0 0 1 1.1 -1.1zM17.6 7h0.7999999999999998a1.1 1.1 0 0 1 1.1 1.1v7.8a1.1 1.1 0 0 1 -1.1 1.1h-0.7999999999999998a1.1 1.1 0 0 1 -1.1 -1.1v-7.8a1.1 1.1 0 0 1 1.1 -1.1zM7.5 12h9M2 10.5v3M22 10.5v3" fill="none" stroke="#101114" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" fill="none" stroke="#101114" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
  ],
  dark: [
    '<svg width="300" height="225" viewBox="0 0 240 180" aria-hidden="true"><g transform="translate(240 0) scale(-1 1)"><path d="M90 152V46q0-4 4-4h52q4 0 4 4v106M150 42l25-8q4-1.2 4 3v124q0 4-4 3l-25-10M168.6 100a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0zM30 152h60M190 152h20M44 130h26l-3 19q-.5 3-3.5 3h-13q-3 0-3.5-3z" fill="none" stroke="#F4F4F6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path d="M57 130c-1-12 3-20 11-25M57 130c-4-8-10-12-18-11" fill="none" stroke="#B4E079" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.55" d="M110 59.7q0.945 5.3549999999999995 6.3 6.3q-5.3549999999999995 0.945 -6.3 6.3q-0.945 -5.3549999999999995 -6.3 -6.3q5.3549999999999995 -0.945 6.3 -6.3z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.85" d="M134 81.8q0.63 3.57 4.2 4.2q-3.57 0.63 -4.2 4.2q-0.63 -3.57 -4.2 -4.2q3.57 -0.63 4.2 -4.2z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.2" d="M106 100.15q0.5775 3.2725000000000004 3.8500000000000005 3.8500000000000005q-3.2725000000000004 0.5775 -3.8500000000000005 3.8500000000000005q-0.5775 -3.2725000000000004 -3.8500000000000005 -3.8500000000000005q3.2725000000000004 -0.5775 3.8500000000000005 -3.8500000000000005z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:1" d="M130 118.4q0.8400000000000001 4.760000000000001 5.6000000000000005 5.6000000000000005q-4.760000000000001 0.8400000000000001 -5.6000000000000005 5.6000000000000005q-0.8400000000000001 -4.760000000000001 -5.6000000000000005 -5.6000000000000005q4.760000000000001 -0.8400000000000001 5.6000000000000005 -5.6000000000000005z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:0.45" d="M122.4 62a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path class="star" style="--i:1.2" d="M110.4 132a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z" fill="none" stroke="#EDC461" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M5.6 10.5h12.8a1.6 1.6 0 0 1 1.6 1.6v6.3a1.6 1.6 0 0 1 -1.6 1.6h-12.8a1.6 1.6 0 0 1 -1.6 -1.6v-6.3a1.6 1.6 0 0 1 1.6 -1.6zM4.6 6.7l13.6-3.1a1.3 1.3 0 0 1 1.6 1l.5 2.1-15.9 3.6-.5-2.1a1.3 1.3 0 0 1 .7-1.5zM9 5.6l1.8 3M13.6 4.6l1.8 3" fill="none" stroke="#F4F4F6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M5.6 7h0.7999999999999998a1.1 1.1 0 0 1 1.1 1.1v7.8a1.1 1.1 0 0 1 -1.1 1.1h-0.7999999999999998a1.1 1.1 0 0 1 -1.1 -1.1v-7.8a1.1 1.1 0 0 1 1.1 -1.1zM17.6 7h0.7999999999999998a1.1 1.1 0 0 1 1.1 1.1v7.8a1.1 1.1 0 0 1 -1.1 1.1h-0.7999999999999998a1.1 1.1 0 0 1 -1.1 -1.1v-7.8a1.1 1.1 0 0 1 1.1 -1.1zM7.5 12h9M2 10.5v3M22 10.5v3" fill="none" stroke="#F4F4F6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style="overflow: visible; flex: none"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" fill="none" stroke="#F4F4F6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>',
  ],
};
