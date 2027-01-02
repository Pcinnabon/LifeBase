// Finished activities stay at the end of the same list, folded.
function archiveToggle(open) {
  return jump(
    DS.button(
      "archive",
      t("Архив · 2|Archive · 2") + art[open ? "ChevronUp" : "ChevronDown"],
      "soft",
    ).replace("<button", '<button aria-expanded="' + open + '"'),
    open ? "PROG.list" : "PROG.archive",
  );
}
// Long forms show a failed save right under the bar.
const notSaved = () =>
  h(
    "text.error",
    t("Не сохранено. Проверьте подключение.|Not saved. Check your connection."),
  );
function programs(open) {
  const archived = (name, detail, glyph) =>
    task(name, detail, "PROG.archive.menu", glyph);
  return (
    task("Силовая|Strength", "Пн · Ср · Пт · 8 из 12|Mon · Wed · Fri · 8 of 12", "PROG.card") +
    task(
      "Зарядка|Morning routine",
      "Каждый день|Every day",
      "PROG.card.practice",
      "ListChecks",
    ) +
    alt("Порядок тренировок|Order of workouts", "HOME.order") +
    archiveToggle(open) +
    (open
      ? archived("Бег|Running", "До 9 мая|Until May 9") +
        archived("Йога|Yoga", "До 2 апреля|Until April 2", "ListChecks")
      : "")
  );
}
groupOf(20, "PROG.list", "", (p) => {
  const title = "Мои занятия|My activities";
  p("", title, () => programs(false));
  p(
    "empty",
    title,
    () =>
      summary(
        "Нет занятий|No activities",
        "",
        "Возьмите пример или соберите своё.|Use a sample or build your own.",
        "Lift",
      ) +
      go("Добавить|Add", "PROG.new") +
      archiveToggle(false),
  );
  p("loading", title, () => j("loading"));
  p("error", title, () =>
    retry("Проверьте подключение.|Check your connection.", "PROG.list"),
  );
});
// What a program holds before it is saved: a sample, a file or a pasted answer.
const rule =
  "Когда легко во всех подходах, прибавьте 2 кг.|Once every set feels easy, add 2 kg.";
const programView = (errors = [], skipped = "") =>
  summary(
    "Силовая|Strength",
    "12 тренировок|12 workouts",
    "3 раза в неделю · Гантели и коврик|3 days a week · Dumbbells and a mat",
  ) +
  (errors.length ? errors.map((x) => h("text.error", t(x))).join("") : note(rule)) +
  (skipped ? note(skipped) : "") +
  panel(
    heading("Тренировки по очереди|Workouts in turn"),
    line("Верх|Upper body", "Варианты А и Б · 9 упражнений|Variants A and B · 9 exercises", "PROG.new.preview"),
    line("Низ|Lower body", "Варианты А и Б · 5 упражнений|Variants A and B · 5 exercises", "PROG.new.preview"),
  );
groupOf(20, "PROG.new", "PROG.list", (p) => {
  p("", "Новое занятие|New activity", () =>
    sheet(
      "PROG.list",
      "Новое занятие|New activity",
      task(
        "С нейросетью|With an AI assistant",
        "Составить или загрузить файл|Build one or load a file",
        "PROG.ai",
        "Spark",
      ),
      task(
        "Из примеров|Samples",
        "Готовые занятия|Ready activities",
        "PROG.new.samples",
        "Library",
      ),
      task(
        "С нуля|From scratch",
        "Свои упражнения|Your own exercises",
        "PROG.practice.empty",
        "Pencil",
      ),
      ghost("Отмена|Cancel", "PROG.list"),
    ),
  );
  p(
    "samples",
    "Примеры|Samples",
    () =>
      task(
        "Силовая|Strength",
        "3 раза в неделю · Гантели|3 days a week · Dumbbells",
        "PROG.new.preview",
      ) +
      task(
        "Зарядка|Morning routine",
        "Каждый день · Без оборудования|Every day · No equipment",
        "PROG.practice",
        "ListChecks",
      ),
  );
  p(
    "preview",
    "Просмотр|Preview",
    () =>
      programView() +
      actions(
        go("Выбрать дни|Choose days", "PROG.card.days"),
        alt("Изменить перед стартом|Edit first", "PROG.edit"),
      ),
    "PROG.new",
  );
  p(
    "invalid",
    "Просмотр|Preview",
    () =>
      programView([
        "Верх, вариант А, «Жим гантелей»: нет повторений или времени.|Upper body, variant A, Dumbbell press: no repetitions or time.",
        "Низ, вариант Б, «Стульчик у стены»: время «сорок», а нужно число секунд.|Lower body, variant B, Wall sit: the time is “forty”, a number of seconds is needed.",
      ]) +
      actions(
        go("Скопировать ошибку для нейросети|Copy the error for the assistant", "PROG.new.invalid"),
        alt("Исправить самому|Fix it myself", "PROG.edit.load"),
        ghost("Загрузить другой файл|Load another file", "PROG.ai.copied"),
      ),
    "PROG.new",
  );
  // Fields the app does not know do not stop a program: they are named and left out.
  p(
    "skipped",
    "Просмотр|Preview",
    () =>
      programView(
        [],
        "Лишние поля пропущены: tempo, rpe.|Unknown fields left out: tempo, rpe.",
      ) + go("Выбрать дни|Choose days", "PROG.card.days"),
    "PROG.new",
  );
});
// The request goes to any assistant as text or as a file, the program comes back the same way.
groupOf(20, "PROG.ai", "PROG.new", (p) => {
  const steps = ({ fix = false, copied = false, failed = "" } = {}) => {
    const here = fix ? "PROG.ai.fix" : "PROG.ai.copied",
      ready = fix ? "PROG.ai.next" : "PROG.new.preview";
    return panel(
      j(
        "step",
        1,
        t("Отправьте запрос нейросети|Send the request to an assistant"),
        t(
          fix
            ? "В нём программа и итоги 8 тренировок. Имени и почты нет.|It holds the program and the results of 8 workouts. No name or email."
            : "Подойдёт любая. В запросе только правила, ваших данных нет.|Any assistant will do. The request holds rules only, none of your data.",
        ),
        actions(
          copied
            ? alt("Скопировано|Copied", here)
            : go("Скопировать текст|Copy the text", here),
          alt("Скачать файлом|Download as a file", here),
          ghost("Что в запросе|What’s inside", fix ? "PROG.ai.text.fix" : "PROG.ai.text"),
        ),
      ),
      j(
        "step",
        2,
        t("Ответьте на вопросы|Answer the questions"),
        t(
          fix
            ? "Нейросеть спросит, что было легко, тяжело или больно, расскажет, что поменяет, и пришлёт программу в формате JSON.|The assistant asks what was easy, hard or painful, tells you what it will change and sends the program as JSON."
            : "Нейросеть спросит про снаряды, цель и время, потом пришлёт программу в формате JSON.|The assistant asks about equipment, your goal and time, then sends the program as JSON.",
        ),
      ),
      j(
        "step",
        3,
        t("Загрузите программу|Load the program"),
        failed
          ? ""
          : t("Файл JSON или блок кода с ним. Остальная переписка не нужна.|The JSON file or the code block with it. The rest of the chat is not needed."),
        (failed ? h("text.error", t(failed)) : "") +
          actions(
            (copied ? go : alt)("Выбрать файл|Choose a file", ready),
            alt("Вставить JSON|Paste JSON", fix ? "PROG.ai.paste.fix" : "PROG.ai.paste"),
            failed ? ghost("Скопировать ошибку для нейросети|Copy the error for the assistant", here) : "",
          ),
      ),
    );
  };
  const title = "С нейросетью|With an AI assistant";
  p("", title, () => steps());
  p("copied", title, () => steps({ copied: true }));
  // Each refusal says what is wrong and what to do. Mistakes inside a program are PROG.new.invalid.
  for (const [key, failed] of [
    [
      "invalid",
      "Здесь нет JSON. Скопируйте блок кода целиком: от первой скобки { до последней }.|There is no JSON here. Copy the whole code block, from the first { to the last }.",
    ],
    [
      "cut",
      "JSON обрывается на упражнении «Тяга гантели». Попросите нейросеть прислать его целиком, лучше файлом.|The JSON breaks off at Dumbbell row. Ask the assistant to send all of it, best as a file.",
    ],
    [
      "foreign",
      "Это JSON, но не программа LifeBase. Отправьте нейросети запрос из шага 1.|This is JSON, but not a LifeBase program. Send the assistant the request from step 1.",
    ],
  ])
    p(key, title, () => steps({ copied: true, failed }));
  p("fix", "Обновить «Силовую»|Update Strength", () => steps({ fix: true }), "PROG.card");
  const inside = (parent, ...rows) =>
    sheet(
      parent,
      "Что в запросе|What’s inside",
      ...rows,
      ghost("Закрыть|Close", parent),
    );
  p(
    "text",
    title,
    () =>
      inside(
        "PROG.ai",
        row("Сначала спросит|Asks first", "Снаряды и тренажёры|Equipment"),
        row("Потом|Then", "Цель, опыт, время, травмы|Goal, experience, time, injuries"),
        row("Предложит|Suggests", "Самую простую программу|The simplest program"),
        row("Пришлёт|Sends", "После вашего согласия|Once you agree"),
      ),
    "PROG.ai",
  );
  p(
    "text.fix",
    title,
    () =>
      inside(
        "PROG.ai.fix",
        row("Программа|Program", "Силовая|Strength"),
        row("Итоги|Results", "8 тренировок|8 workouts"),
        row("Пропуски|Missed", "2, с причинами|2, with reasons"),
        row("Заметки|Notes", "1"),
      ),
    "PROG.ai.fix",
  );
  // A field, not the clipboard: every browser lets a person paste, few let a page read.
  for (const [key, from, to] of [
    ["paste", "PROG.ai.copied", "PROG.new.preview"],
    ["paste.fix", "PROG.ai.fix", "PROG.ai.next"],
  ])
    p(
      key,
      title,
      () =>
        sheet(
          from,
          "Вставить JSON|Paste JSON",
          note(
            "Скопируйте в нейросети блок кода с программой: он начинается с { и кончается на }.|Copy the code block with the program: it starts with { and ends with }.",
          ),
          field("Программа в формате JSON|Program as JSON", '{ "format": "lifebase.program", …'.replaceAll('"', "&quot;")),
          go("Проверить|Check", to),
          ghost("Отмена|Cancel", from),
        ),
      from,
    );
  // The assistant has already explained what changes. The log, the streak and the statistics go on.
  p(
    "next",
    "Новая версия|New version",
    () =>
      programView() +
      panel(
        row("Счёт тренировок|Workout count", "Начнётся заново|Starts over"),
        row("Серия и статистика|Streak and statistics", "Продолжатся|Go on"),
        actions(
          go("Обновить программу|Update the program", "PROG.card"),
          ghost("Не обновлять|Don’t update", "PROG.card"),
        ),
      ),
    "PROG.ai.fix",
  );
});
// The load is a table with a row for each set. A new exercise starts with one set of zeros,
// a new set repeats the last one. Zero repetitions or seconds mean "to failure", zero kilograms "no weight".
// Every set of an exercise has repetitions, or every set has a time.
const loadTable = (rows, timed) => {
  const load = t(timed ? "Время|Time" : "Повторения|Reps"),
    weight = t("Вес, кг|Weight, kg");
  return (
    j("setHead", [t("Подход|Set"), load, weight]) +
    rows
      .map(([value, kilograms = "0"], i) =>
        j(
          "setEdit",
          [
            ["", i + 1],
            [load, value],
            [weight, kilograms],
          ],
          i + 1,
          rows.length > 1 ? t("Удалить подход|Remove set") : "",
        ),
      )
      .join("")
  );
};
const exerciseFields = ({
  rows = [["0"]],
  timed = false,
  rest = "00:00",
  hint,
  about,
  each,
  kinds = [],
  here,
}) =>
  links(choice("Повторения/Время|Reps/Time", +timed), ...kinds) +
  loadTable(rows, timed) +
  alt("Добавить подход|Add set", here) +
  note(
    timed
      ? "Время 00:00 — держать до отказа, 0 кг — без веса.|A time of 00:00 means to failure, 0 kg means no weight."
      : "0 повторений — до отказа, 0 кг — без веса.|0 reps means to failure, 0 kg means no weight.",
  ) +
  field("Отдых|Rest", rest) +
  j(each ? "checked" : "set", t("На каждую сторону|Each side"), "") +
  field("Подсказка, видна в тренировке|Hint, shown in the workout", hint) +
  field("Описание, открывается по нажатию|Description, opens on tap", about);
// A workout without variants and stages: a list of exercises, for example a morning routine.
groupOf(20, "PROG.practice", "PROG.list", (p) => {
  const title = "Редактор|Editor";
  const form = () =>
    [
      field("Название|Name", "Зарядка|Morning routine"),
      field("Тренировок в программе|Workouts in the program", "Без срока|No end"),
      panel(
        heading("Упражнения|Exercises"),
        editRow(
          "Ходьба на месте|Marching in place",
          "02:00 · И в короткой|02:00 · Also in short",
          "PROG.practice.item",
          "first",
        ),
        editRow(
          "Наклоны в стороны|Side bends",
          "3 × 10 · И в короткой|3 × 10 · Also in short",
          "PROG.practice.item",
        ),
        editRow(
          "Растяжка бёдер|Hip stretch",
          "2 × 01:00 · И в короткой|2 × 01:00 · Also in short",
          "PROG.practice.item",
        ),
        editRow(
          "Спокойное дыхание|Calm breathing",
          "2 × 01:30 · И в короткой|2 × 01:30 · Also in short",
          "PROG.practice.item",
          "last",
        ),
        alt("Добавить упражнение|Add exercise", "PROG.practice.new"),
      ),
    ].join("");
  const save = { save: "PROG.practice.saving", leave: "PROG.practice.leave" };
  p("", title, form, "PROG.list", save);
  p("saving", title, form, "PROG.list", { saved: "PROG.card.practice" });
  p("leave", title, () =>
    leaving(
      "PROG.practice",
      "Изменения в «Зарядке» ещё не сохранены.|Your changes to Morning routine aren’t saved yet.",
      "PROG.practice.saving",
      "PROG.card.practice",
    ),
  );
  p("error", title, () => notSaved() + form(), "PROG.list", {
    ...save,
    failed: true,
  });
  // From scratch: a name and one exercise are enough.
  p(
    "empty",
    "Новое занятие|New activity",
    () =>
      [
        field("Название|Name", "Турник|Pull-up bar"),
        field("Тренировок в программе|Workouts in the program", "Без срока|No end"),
        panel(
          heading("Упражнения|Exercises"),
          editRow("Подтягивания|Pull-ups", "1 подход до отказа|1 set to failure", "PROG.edit.load", "only"),
          alt("Добавить упражнение|Add exercise", "PROG.practice.new"),
        ),
        panel(
          note(
            "Для занятий по очереди, например «Верх» и «Низ».|For workouts in turn, such as Upper and Lower body.",
          ),
          alt("Добавить ещё тренировку|Add another workout", "PROG.edit"),
        ),
      ].join(""),
    "PROG.list",
    { save: "PROG.card.days", leave: "PROG.practice.leave" },
  );
  // The short version can have a load of its own.
  const item = (title, name, load) =>
    sheet(
      "PROG.practice",
      title,
      field("Название|Name", name),
      choice("Полная/Короткая|Full/Short", 0),
      exerciseFields(load),
      j("checked", t("В короткой версии|In the short version"), ""),
      go("Готово|Done", "PROG.practice"),
      ghost("Отмена|Cancel", "PROG.practice"),
      name ? del("Удалить упражнение|Delete exercise", "PROG.practice") : "",
    );
  p(
    "item",
    "Упражнение|Exercise",
    () =>
      item("Упражнение|Exercise", "Наклоны в стороны|Side bends", {
        rows: [["10"], ["10"], ["10"]],
        rest: "00:30",
        hint: "Тянитесь вверх, а не вперёд|Reach up, not forward",
        about: "Встаньте прямо, ноги на ширине плеч|Stand tall, feet shoulder-width apart",
        each: true,
        here: "PROG.practice.item",
      }),
    "PROG.practice",
  );
  p(
    "new",
    "Новое упражнение|New exercise",
    () => item("Новое упражнение|New exercise", "", {
        here: "PROG.practice.new",
      }),
    "PROG.practice",
  );
});
// What the card shows without opening the editor: the stages of each variant.
const upperA = [
    ["Разогрев|Warm-up", [["Ходьба|Walk", "02:00"], ["Отжимания от стены|Wall push-ups", "2 × 10"], ["Вращения плеч|Shoulder circles", "01:00"]]],
    [
      "Основная часть|Main part",
      [
        ["Жим гантелей|Dumbbell press", "3 × 8–12 · 8–12 кг|3 × 8–12 · 8–12 kg"],
        ["Тяга гантели|Dumbbell row", "3 × 12 · 10 кг|3 × 12 · 10 kg"],
        ["Отжимания|Push-ups", "2 × до отказа|2 × to failure"],
        ["Боковая планка|Side plank", "2 × 00:45"],
      ],
    ],
    ["Заминка|Cool-down", [["Растяжка груди|Chest stretch", "00:30"], ["Спокойное дыхание|Calm breathing", "01:00"]]],
  ],
  planned = {
    a: upperA,
    "a.next": [
      upperA[0],
      [
        "Основная часть|Main part",
        [
          ["Жим над головой|Overhead press", "3 × 10 · 8 кг|3 × 10 · 8 kg"],
          ["Подтягивания|Pull-ups", "3 × до отказа|3 × to failure"],
          ["Разводка гантелей|Dumbbell fly", "3 × 12 · 6 кг|3 × 12 · 6 kg"],
          ["Планка|Plank", "2 × 01:00"],
        ],
      ],
      upperA[2],
    ],
    b: [
      ["Разогрев|Warm-up", [["Ходьба|Walk", "02:00"]]],
      [
        "Основная часть|Main part",
        [
          ["Приседания|Squats", "3 × 10 · 12 кг|3 × 10 · 12 kg"],
          ["Выпады|Lunges", "3 × 10 · 8 кг|3 × 10 · 8 kg"],
          ["Мостик|Bridge", "2 × 12"],
          ["Подъём на носки|Calf raises", "2 × 15"],
        ],
      ],
    ],
    "b.next": [
      ["Разогрев|Warm-up", [["Ходьба|Walk", "02:00"]]],
      [
        "Основная часть|Main part",
        [
          ["Румынская тяга|Romanian deadlift", "3 × 10 · 14 кг|3 × 10 · 14 kg"],
          ["Зашагивания|Step-ups", "3 × 10 · 8 кг|3 × 10 · 8 kg"],
          ["Мостик на одной ноге|Single-leg bridge", "2 × 8"],
          ["Стульчик у стены|Wall sit", "2 × 00:40"],
        ],
      ],
    ],
    full: [
      [
        "",
        [
          ["Ходьба на месте|Marching in place", "02:00"],
          ["Наклоны в стороны|Side bends", "3 × 10"],
          ["Растяжка бёдер|Hip stretch", "2 × 01:00"],
          ["Спокойное дыхание|Calm breathing", "2 × 01:30"],
        ],
      ],
    ],
    short: [
      [
        "",
        [
          ["Ходьба на месте|Marching in place", "02:00"],
          ["Наклоны в стороны|Side bends", "1 × 10"],
          ["Растяжка бёдер|Hip stretch", "1 × 01:00"],
          ["Спокойное дыхание|Calm breathing", "01:00"],
        ],
      ],
    ],
  };
groupOf(20, "PROG.card", "PROG.list", (p) => {
  // Frequent actions are buttons, the rest waits under the dots in the bar.
  const manage = (edit) =>
    actions(
      go("Изменить|Edit", edit),
      alt("Расписание|Schedule", "PROG.card.days"),
    );
  const more = (to) => ({
    tools: () =>
      jump(DS.button("more", art.Ellipsis, "icon", t("Ещё|More")), to),
  });
  const menu = (card, name) =>
    sheet(
      card,
      name,
      task("Скачать|Download", "Файл JSON|JSON file", card, "Download"),
      task(
        "В архив|Archive",
        "История останется|Your history stays",
        "PROG.archive.confirm",
        "Archive",
      ),
      ghost("Отмена|Cancel", card),
    );
  const upcoming = () =>
    panel(
      heading("Тренировки по очереди|Workouts in turn"),
      line("Верх|Upper body", "14 июня · Вариант А|June 14 · Variant A", "PROG.card.a"),
      line("Низ|Lower body", "16 июня · Вариант А|June 16 · Variant A", "PROG.card.b"),
    );
  const update = () =>
    task(
      "Обновить с нейросетью|Update with an AI assistant",
      "По итогам 8 тренировок|From the results of 8 workouts",
      "PROG.ai.fix",
      "Spark",
    );
  const streak = () =>
    task(
      "Статистика|Statistics",
      "Серия 5 · рекорд 8|Streak 5 · best 8",
      "CAL.stats",
      "ChartColumn",
    );
  p(
    "",
    "Силовая|Strength",
    () =>
      summary(
        "8 из 12|8 of 12",
        "Тренировок пройдено|Workouts done",
        "Пн · Ср · Пт|Mon · Wed · Fri",
      ) +
      note(rule) +
      upcoming() +
      update() +
      streak() +
      manage("PROG.edit"),
    "PROG.list",
    more("PROG.card.menu"),
  );
  // The program goes round again until its owner chooses what is next.
  p(
    "over",
    "Силовая|Strength",
    () =>
      summary(
        "12 из 12|12 of 12",
        "Программа пройдена|Program finished",
        "Пока идёт по второму кругу|Now going round again",
      ) +
      actions(
        go("Составить продолжение|Build the next one", "PROG.ai.fix"),
        alt("Повторить ещё раз|Repeat it", "PROG.card"),
        ghost("В архив|Archive", "PROG.archive.confirm"),
      ) +
      upcoming() +
      streak(),
    "PROG.list",
    more("PROG.card.menu"),
  );
  p(
    "practice",
    "Зарядка|Morning routine",
    () =>
      summary(
        "Каждый день|Every day",
        "Без срока|No end",
        "Рекорд 12 дней подряд|Best streak: 12 days",
      ) +
      panel(
        heading("Что внутри|What’s inside"),
        line("Полная · 12 мин|Full · 12 min", "4 упражнения|4 exercises", "PROG.card.full"),
        line("Короткая · 5 мин|Short · 5 min", "4 упражнения|4 exercises", "PROG.card.short"),
      ) +
      task(
        "Обновить с нейросетью|Update with an AI assistant",
        "По итогам 11 дней|From the results of 11 days",
        "PROG.ai.fix",
        "Spark",
      ) +
      task(
        "Статистика|Statistics",
        "9 из 11 дней|9 of 11 days",
        "CAL.stats",
        "ChartColumn",
      ) +
      manage("PROG.practice"),
    "PROG.list",
    more("PROG.card.practice.menu"),
  );
  p(
    "menu",
    "Ещё|More",
    () => menu("PROG.card", "Силовая|Strength"),
    "PROG.card",
  );
  p(
    "practice.menu",
    "Ещё|More",
    () => menu("PROG.card.practice", "Зарядка|Morning routine"),
    "PROG.card.practice",
  );
  const look = (card, title, key, variants = "") =>
    sheet(
      card,
      title,
      variants,
      ...planned[key].map(
        ([stage, items]) =>
          (stage ? heading(stage) : "") + items.map(([name, load]) => row(name, load)).join(""),
      ),
      ghost("Закрыть|Close", card),
    );
  for (const [key, title] of [
    ["a", "Верх|Upper body"],
    ["b", "Низ|Lower body"],
  ])
    for (const [i, id] of [key, key + ".next"].entries())
      p(
        id,
        title,
        () =>
          look(
            "PROG.card",
            title,
            id,
            links(
              choice("Вариант А/Вариант Б|Variant A/Variant B", i),
              "PROG.card." + key,
              "PROG.card." + key + ".next",
            ),
          ),
        "PROG.card",
      );
  for (const [key, title] of [
    ["full", "Полная · 12 мин|Full · 12 min"],
    ["short", "Короткая · 5 мин|Short · 5 min"],
  ])
    p(key, title, () => look("PROG.card.practice", title, key), "PROG.card.practice");
  p(
    "days",
    "Расписание|Schedule",
    () =>
      sheet(
        "PROG.card",
        "Расписание|Schedule",
        field("Начало|Starts", "14.06.2027|06/14/2027"),
        h("week.days", t("Пн Вт Ср Чт Пт Сб Вс|Mo Tu We Th Fr Sa Su").split(" ")),
        note(
          "12 тренировок займут около 4 недель.|12 workouts take about 4 weeks.",
        ),
        go("Сохранить|Save", "PROG.card"),
        ghost("Отмена|Cancel", "PROG.card"),
      ),
    "PROG.card",
  );
});
groupOf(20, "PROG.edit", "PROG.confirm", (p) => {
  const form = () =>
    j(
      "editor",
      field("Название|Name", "Силовая|Strength") +
        field("Описание|Description", rule) +
        field("Тренировок в программе|Workouts in the program", "12"),
      heading("Тренировки по очереди|Workouts in turn") +
        editRow(
          "Верх|Upper body",
          "Варианты А и Б · 9 упражнений|Variants A and B · 9 exercises",
          "PROG.edit.day",
          "first",
        ) +
        editRow(
          "Низ|Lower body",
          "Варианты А и Б · 5 упражнений|Variants A and B · 5 exercises",
          "PROG.edit.day",
          "last",
        ) +
        alt("Добавить тренировку|Add workout", "PROG.edit.day") +
        note(
          "Записи прошлых тренировок не изменятся.|Logged workouts stay as they are.",
        ),
    );
  const save = { save: "PROG.edit.saving", leave: "PROG.confirm" };
  p("", "Редактор|Editor", form, "PROG.confirm", save);
  p("saving", "Редактор|Editor", form, "PROG.confirm", { saved: "PROG.card" });
  p("error", "Редактор|Editor", () => notSaved() + form(), "PROG.confirm", {
    ...save,
    failed: true,
  });
  // A workout is a part of the program: Back returns to the editor with the changes,
  // Save and Close work as in the editor.
  const loads = {
    "Жим гантелей": "PROG.edit.load",
    "Боковая планка": "PROG.edit.load.time",
  };
  const stage = (name, counts, items, lifted) =>
    panel(
      j(
        "stageEdit",
        t(name),
        t(counts ? "Идёт в зачёт|Counts" : "Не влияет на зачёт|Does not count"),
        "PROG.edit.stage",
      ),
      ...items.map(([label, load], i) =>
        editRow(
          label,
          load,
          loads[label.split("|")[0]] ?? "PROG.edit.load.same",
          items.length === 1 ? "only"
            : i === lifted ? "drag"
            : i ? (i === items.length - 1 ? "last" : "") : "first",
        ),
      ),
      alt("Добавить упражнение|Add exercise", "PROG.edit.load.new"),
    );
  const workout = (lifted) =>
    [
      field("Название|Name", "Верх|Upper body"),
      choice("Вариант А/Вариант Б|Variant A/Variant B", 0),
      ...upperA.map(([name, items], i) => stage(name, i === 1, items, i === 1 ? lifted : -1)),
      del("Удалить тренировку|Delete workout", "PROG.edit"),
    ].join("");
  // A row is dragged by its handle. The arrows do the same without dragging.
  for (const [key, lifted] of [
    ["day", -1],
    ["day.drag", 1],
  ])
    p(key, "Верх|Upper body", () => workout(lifted), "PROG.edit", {
      save: "PROG.edit.saving",
      leave: "PROG.confirm",
      part: true,
    });
  p(
    "stage",
    "Этап|Stage",
    () =>
      sheet(
        "PROG.edit.day",
        "Этап|Stage",
        field("Название|Name", "Разогрев|Warm-up"),
        j("set", t("Идёт в зачёт 70 %|Counts towards the 70%"), ""),
        go("Готово|Done", "PROG.edit.day"),
        ghost("Отмена|Cancel", "PROG.edit.day"),
      ),
    "PROG.edit.day",
  );
  for (const [key, name, load] of [
    [
      "load",
      "Жим гантелей|Dumbbell press",
      {
        rows: [
          ["12", "8"],
          ["10", "10"],
          ["0", "12"],
        ],
        rest: "01:30",
        hint: "Лопатки прижаты к скамье|Shoulder blades on the bench",
        about: "Лягте на скамью, поставьте стопы на пол|Lie on the bench, feet on the floor",
      },
    ],
    [
      "load.same",
      "Тяга гантели|Dumbbell row",
      {
        rows: Array(3).fill(["12", "10"]),
        rest: "01:30",
        hint: "Локоть идёт вдоль корпуса|Keep the elbow close",
        about: "Обопритесь рукой и коленом на скамью|Rest a hand and a knee on the bench",
        each: true,
      },
    ],
    [
      "load.time",
      "Боковая планка|Side plank",
      {
        rows: Array(2).fill(["00:45"]),
        timed: true,
        rest: "01:00",
        hint: "Локоть под плечом|Elbow under the shoulder",
        about: "Лягте на бок и поднимите таз|Lie on your side and lift your hips",
        each: true,
      },
    ],
    ["load.new", "", {}],
  ])
    p(
      key,
      name ? "Упражнение|Exercise" : "Новое упражнение|New exercise",
      () =>
        sheet(
          "PROG.edit.day",
          name ? "Упражнение|Exercise" : "Новое упражнение|New exercise",
          field("Название|Name", name),
          exerciseFields({
            ...load,
            here: "PROG.edit." + key,
            kinds: ["PROG.edit.load.same", "PROG.edit.load.time"],
          }),
          go("Готово|Done", "PROG.edit.day"),
          ghost("Отмена|Cancel", "PROG.edit.day"),
          name ? del("Удалить упражнение|Delete exercise", "PROG.edit.day") : "",
        ),
      "PROG.edit.day",
    );
});
groupOf(20, "PROG.confirm", "PROG.edit", (p) =>
  p("", "Редактор|Editor", () =>
    leaving(
      "PROG.edit",
      "Изменения в «Силовой» ещё не сохранены.|Your changes to Strength aren’t saved yet.",
      "PROG.edit.saving",
      "PROG.card",
    ),
  ),
);
groupOf(20, "PROG.archive", "PROG.list", (p) => {
  const list = {
    id: "PROG.list",
    base: "PROG.list",
    title: "Мои занятия|My activities",
    previous: "",
    render: () => programs(true),
  };
  p("", "Архив|Archive", () => over(list, ""));
  p(
    "menu",
    "Архив|Archive",
    () =>
      over(
        list,
        h(
          "sheet",
          t("Бег|Running"),
          task(
            "Статистика|Statistics",
            "Рекорд 9 занятий|Best: 9 sessions",
            "CAL.stats",
            "ChartColumn",
          ) +
            alt("Восстановить|Restore", "PROG.card.days") +
            alt("Начать сначала|Start over", "PROG.card.days") +
            alt("Скачать JSON|Download JSON") +
            del("Удалить навсегда|Delete permanently", "PROG.archive.delete") +
            ghost("Отмена|Cancel", "PROG.archive"),
        ),
      ),
    "PROG.archive",
  );
  p(
    "confirm",
    "Архив|Archive",
    () =>
      confirmAction(
        "Убрать «Силовую» в архив?|Archive Strength?",
        "Занятие исчезнет из расписания. История останется.|It leaves the schedule. Your history stays.",
        "В архив|Archive",
        "PROG.archive",
        "PROG.card",
        "main",
      ),
    "PROG.card",
  );
  p(
    "delete",
    "Удаление|Delete activity",
    () =>
      confirmAction(
        "Удалить навсегда?|Delete forever?",
        "Будут удалены все записи и статистика.|All records and statistics will be lost.",
        "Удалить|Delete",
        "PROG.list",
        "PROG.archive",
        "danger",
        list,
      ),
    "PROG.archive",
  );
});
