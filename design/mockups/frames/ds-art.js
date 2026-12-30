// Review drafts. Shared 240 x 180 illustration grid, round line caps and flat section accents.
// The flag flies all the time: one wave runs along the cloth every 2 seconds.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
// The cloth is fixed at the pole and swings wider towards the free edge.
const PHASES = 16;
const sway = (x, phase) => {
  const u = (x - 67) / 43;
  return 5 * Math.sin((u * Math.PI) / 2) * Math.sin(2 * Math.PI * (u * 0.85 - phase));
};
const edge = (from, to, y, phase) => {
  // Cubic pieces follow the wave, so the edge has no corners.
  const step = (to - from) / 4;
  const slope = (x) => (sway(x + 0.1, phase) - sway(x - 0.1, phase)) / 0.2;
  let path = "";
  for (let i = 0; i < 4; i++) {
    const a = from + step * i,
      b = a + step;
    path +=
      "C" +
      [
        a + step / 3,
        y + sway(a, phase) + (slope(a) * step) / 3,
        b - step / 3,
        y + sway(b, phase) - (slope(b) * step) / 3,
        b,
        y + sway(b, phase),
      ]
        .map((n) => n.toFixed(1))
        .join(" ");
  }
  return path;
};
const cloth = (phase) =>
  "M67 60V28" +
  edge(67, 110, 28, phase) +
  "V" +
  (60 + sway(110, phase)).toFixed(1) +
  edge(110, 67, 60, phase) +
  "Z";
const mark = (phase) =>
  "M" +
  [
    [78, 43],
    [85, 49],
    [98, 36],
  ]
    .map(([x, y]) => x + " " + (y + sway(x, phase)).toFixed(1))
    .join("L");
const wave = (shape) =>
  still
    ? ""
    : `<animate attributeName="d" dur="2s" repeatCount="indefinite" values="${Array.from({ length: PHASES + 1 }, (_, i) => shape(i / PHASES)).join(";")}"/>`;
const homeArt = {
  Balance: ["Вес и цель","Weight and goal",'<rect x="50" y="30" width="140" height="120" rx="28" fill="var(--paper)"/><path d="M79 56Q120 32 161 56L149 82Q120 68 91 82Z" fill="var(--leaf)"/><path d="M120 76l14-22M88 103v25m64-25v25" stroke-width="5"/><circle cx="182" cy="129" r="23" fill="var(--paper)"/><path d="m171 128 8 8 14-16" stroke-width="4"/>'],
  Statement: ["Выписка загружена","Statement uploaded",'<path d="M66 24h66l26 26v94q0 6-6 6H66q-6 0-6-6V30q0-6 6-6Z" fill="var(--paper)"/><path d="M132 24v20q0 6 6 6h20Z" fill="var(--leaf)"/><path d="M76 46h34" stroke-width="5"/><path d="M76 70h28m22 0h16M76 90h36m18 0h12" stroke-width="4"/><path d="M76 110h24m-24 20h32" stroke-width="4"/><circle cx="164" cy="124" r="30" fill="var(--leaf)"/><path class="mark" d="m150 124 10 10 18-20" stroke-width="5"/>'],
  StatementProblem: ["Выписка с ошибкой","Statement with a problem",'<path d="M66 24h66l26 26v94q0 6-6 6H66q-6 0-6-6V30q0-6 6-6Z" fill="var(--paper)"/><path d="M132 24v20q0 6 6 6h20Z" fill="var(--leaf)"/><path d="M76 46h34" stroke-width="5"/><path d="M76 70h28m22 0h16M76 90h36m18 0h12" stroke-width="4"/><path d="M76 110h40M76 130h28" stroke-width="4" stroke-dasharray="1 8"/><circle cx="164" cy="124" r="30" fill="var(--paper)"/><path class="mark" d="M164 109v18m0 11v1" stroke-width="5"/>'],
  Receipt: ["Первая выписка","First statement",'<path d="M66 26h92v126l-15-10-15 10-16-10-15 10-16-10-15 10Z" fill="var(--paper)"/><path d="M84 52h34m-34 22h56M84 96h44" stroke-width="5"/><circle cx="170" cy="118" r="30" fill="var(--leaf)"/><path class="mark" d="m156 118 10 10 18-20" stroke-width="5"/>'],
  Friends: ["Друзья","Friends",'<path d="M46 144q0-46 40-46t40 46Z" fill="var(--paper)"/><circle cx="86" cy="66" r="24" fill="var(--paper)"/><path d="M114 144q0-46 40-46t40 46Z" fill="var(--leaf)"/><circle cx="154" cy="66" r="24" fill="var(--leaf)"/><path class="mark" d="m107 34 10 10 18-20" stroke-width="5"/>'],
  Shelf: ["Что есть дома","What is at home",'<path d="M40 78h144M40 146h144" stroke-width="6"/><path d="M56 42h30v36H56zM60 34h22v8H60z" fill="var(--paper)"/><path d="M104 78V52a14 14 0 0 1 28 0v26Z" fill="var(--leaf)"/><path d="M58 104h46v42H58zM58 118h46" fill="var(--paper)"/><circle cx="150" cy="122" r="24" fill="var(--leaf)"/><path class="mark" d="m139 122 8 8 15-16" stroke-width="5"/>'],
  Tasks: ["Первые дела","First errands",'<rect x="62" y="28" width="104" height="126" rx="12" fill="var(--paper)"/><path d="M94 28v-8h40v8"/><circle cx="84" cy="62" r="8" fill="var(--leaf)"/><circle cx="84" cy="92" r="8"/><circle cx="84" cy="122" r="8"/><path d="M104 62h44m-44 30h34m-34 30h40" stroke-width="5"/><circle cx="170" cy="122" r="28" fill="var(--leaf)"/><path class="mark" d="m157 122 9 9 17-19" stroke-width="5"/>'],
  Lift: ["Занятия","Activities",'<g transform="rotate(-24 120 90)" fill="var(--paper)"><rect x="28" y="81" width="184" height="18" rx="8"/><g fill="var(--leaf)"><rect x="45" y="54" width="21" height="72" rx="6"/><rect x="66" y="39" width="24" height="102" rx="8"/><rect x="150" y="39" width="24" height="102" rx="8"/><rect x="174" y="54" width="21" height="72" rx="6"/></g></g><path d="M35 154h158m-91-104 6-20m-17 26-8-14" stroke-width="3"/>'],
  Device: ["Установка","Installation",'<rect x="75" y="16" width="90" height="148" rx="16" fill="var(--paper)"/><path d="M108 26h24m-22 127h20" stroke-width="4"/><rect x="91" y="51" width="58" height="58" rx="14" fill="var(--leaf)"/><path d="M120 64v30m-13-13 13 13 13-13M47 126h20m107-83h20" stroke-width="4"/>'],

  MovieNight: [
    "Первый киносписок",
    "First watchlist",
    `<rect x="46" y="43" width="148" height="94" rx="12" fill="var(--paper)"/><path d="M46 65h148M46 116h148M64 43v22m25-22v22m25-22v22m25-22v22m25-22v22M64 116v21m25-21v21m25-21v21m25-21v21m25-21v21"/><circle cx="120" cy="90" r="34" fill="var(--leaf)"/><path d="M112 75v30l23-15z" fill="var(--paper)"/>`,
  ],
  Inbox: [
    "Выберите разделы",
    "Choose sections",
    `<path fill="var(--paper)" d="M43 108 60 80h120l17 28"/><g transform="rotate(-12 92 70)"><rect x="62" y="35" width="62" height="73" rx="7" fill="var(--paper)"/><path d="M76 51h32M76 61h18"/><path fill="var(--leaf)" d="m86 72 17 9-17 9z"/></g><g transform="rotate(12 151 75)"><rect x="119" y="43" width="58" height="62" rx="6" fill="var(--leaf)"/><path d="M148 55v26m-13-13h26" stroke="var(--line)"/></g><path fill="var(--leaf)" d="M43 106h47l11 13h38l11-13h47v32q0 6-6 6H49q-6 0-6-6z"/>`,
  ],
  CircleCheck: [
    "На сегодня всё",
    "All done",
    `<g class="sun"><circle cx="151" cy="55" r="28" fill="var(--leaf)"/><path class="rays" d="M151 15v-7m31 17 6-6m3 36h9"/></g><path class="cloud" d="M110 76q9-12 18-5 11-18 24 0h10"/><path d="M22 133q41-32 110-41 40-5 69 13" fill="var(--paper)"/><path d="M43 143 68 59l26 84M60 101l9-7 11 6" fill="var(--paper)"/><path fill="var(--leaf)" d="${cloth(0)}">${wave(cloth)}</path><path class="tick-line" d="${mark(0)}" stroke-width="3">${wave(mark)}</path><path d="M120 143q-26-12 15-21 42-9 8-30M167 119l39 10M40 143h149"/>`,
  ],
  WifiOff: [
    "Без сети",
    "Offline",
    `<path fill="var(--paper)" d="M62 92c-40 0-32-47-3-48 7-38 62-37 72-5 33-9 49 41 14 53z"/><path class="arc" d="M79 60q24-18 49 0"/><path class="arc" d="M89 70q15-11 29 0"/><path d="M101 80h4"/><path d="M31 145q-3-25 31-25h26m64 0h35q23 0 23 25"/><g class="plug left"><path d="M68 107h23v26H68z" fill="var(--leaf)"/><path d="M91 114h12m-12 12h12"/></g><g class="plug right"><path d="M151 107h23v26h-23z" fill="var(--leaf)"/><path d="M139 114h12m-12 12h12"/></g><path class="spark" d="M121 108v-9m-6 35-5 8m17-8 5 8m-20-31-7-6m25 6 7-6"/>`,
  ],
  CircleAlert: [
    "Недоступно",
    "Unavailable",
    `<path d="M42 144h152M70 144l6-88 17 2-5 86" fill="var(--paper)"/><path fill="var(--leaf)" d="m48 38 98 7 23 21-26 17-98-7z"/><path d="m64 58 57 4m-10-11 11 11-13 10"/><circle cx="154" cy="105" r="33" fill="var(--paper)"/><path d="m178 129 23 22" stroke-width="6"/><path d="M154 88v20m0 11v1" stroke-width="4"/><path d="M54 143q-12-30-27-21 1 15 27 21zm1-1q12-16 4-28-13 10-4 28z" fill="var(--leaf)"/>`,
  ],
};
function drawHomeArt(k) {
  return (
    '<svg aria-hidden="true" data-ds="art.' +
    k +
    '" width="240" height="180" viewBox="0 0 240 180" fill="none" stroke="var(--line)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M20 144h10m168 0h23M32 47v12m-6-6h12m159 21v12m-6-6h12" stroke="var(--accent)"/><path d="M205 25q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9z" fill="var(--leaf)"/>' +
    homeArt[k][2] +
    "</svg>"
  );
}
if (typeof library !== "undefined")
  for (const [k, [label]] of Object.entries(homeArt))
    library["art." + k] = [7, label, () => drawHomeArt(k)];

const scenes = {
  // The same door after the setup: wide open, a tick inside and the plant in bloom.
  Ready: ["Настройка закончена", '<svg data-ds="art.Ready" width="300" height="225" viewBox="0 0 240 180" fill="none" stroke="var(--line)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="translate(240 0) scale(-1 1)"><path d="M90 152V46q0-4 4-4h52q4 0 4 4v106M150 42l25-8q4-1.2 4 3v124q0 4-4 3l-25-10M168.6 100a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0zM30 152h60M190 152h20M44 130h26l-3 19q-.5 3-3.5 3h-13q-3 0-3.5-3z"/><path d="M57 130c-1-12 3-20 11-25M57 130c-4-8-10-12-18-11" stroke="var(--art-leaf)"/></g><g stroke="var(--art-star)"><path class="star" style="--i:0.2" d="M126 54.7q0.945 5.3549999999999995 6.3 6.3q-5.3549999999999995 0.945-6.3 6.3q-0.945-5.3549999999999995-6.3-6.3q5.3549999999999995-0.945 6.3-6.3z"/><path class="star" style="--i:1" d="M106 69.8q0.63 3.5700000000000003 4.2 4.2q-3.5700000000000003 0.63-4.2 4.2q-0.63-3.5700000000000003-4.2-4.2q3.5700000000000003-0.63 4.2-4.2z"/><path class="star" style="--i:0.45" d="M133 117.4q0.84 4.76 5.6 5.6q-4.76 0.84-5.6 5.6q-0.84-4.76-5.6-5.6q4.76-0.84 5.6-5.6z"/><path class="star" style="--i:1.2" d="M105 115.1q0.585 3.315 3.9 3.9q-3.315 0.585-3.9 3.9q-0.585-3.315-3.9-3.9q3.315-0.585 3.9-3.9z"/><path class="star" style="--i:0.55" d="M137.4 76a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z"/><path class="star" style="--i:0.85" d="M117.4 136a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z"/><path class="trace" d="m109 98 8 9 15-18" stroke-width="2.4"/></g></svg>'],
  Trophy: ["Тренировка засчитана", '<svg data-ds="art.Trophy" width="250" height="188" viewBox="0 0 240 180" aria-hidden="true"><path d="M86 40h68c0 32-14 52-34 56-20-4-34-24-34-56zM91 47h58M116 96v10M124 96v10M113 106h14a3 3 0 0 1 3 3v0a3 3 0 0 1 -3 3h-14a3 3 0 0 1 -3 -3v0a3 3 0 0 1 3 -3zM115 112q0 8-7 12h24q-7-4-7-12M103 124h34a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-34a3 3 0 0 1 -3 -3v-2a3 3 0 0 1 3 -3zM92 150v-14q0-4 4-4h48q4 0 4 4v14M40 150h160M111 62l6 6 12-12" fill="none" stroke="var(--on-surface)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path d="M84 128C64 116 58 88 66 58M156 128C176 116 182 88 174 58" fill="none" stroke="var(--workouts)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><g transform="translate(70 118) rotate(-120) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(170 118) rotate(-60) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(64 102) rotate(-105) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(176 102) rotate(-75) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(62 86) rotate(-95) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(178 86) rotate(-85) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(63 70) rotate(-85) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(177 70) rotate(-95) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(72 116) rotate(-30) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(168 116) rotate(210) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(66 98) rotate(-15) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(174 98) rotate(195) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(64 82) rotate(0) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(176 82) rotate(180) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>'],
  Tickets: ["Здесь пока пусто", '<svg data-ds="art.Tickets" width="280" height="210" viewBox="0 0 240 180" aria-hidden="true"><path d="M76 84h88q5 0 4.4 5l-9.6 66q-.8 5-5.8 5H87q-5 0-5.8-5L71.6 89q-.6-5 4.4-5z" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" transform="translate(5 4)"></path><path d="M52 45q1.05 5.95 7 7q-5.95 1.05 -7 7q-1.05 -5.95 -7 -7q5.95 -1.05 7 -7zM192 35.1q0.7349999999999999 4.164999999999999 4.8999999999999995 4.8999999999999995q-4.164999999999999 0.7349999999999999 -4.8999999999999995 4.8999999999999995q-0.7349999999999999 -4.164999999999999 -4.8999999999999995 -4.8999999999999995q4.164999999999999 -0.7349999999999999 4.8999999999999995 -4.8999999999999995zM34 104h10" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path><path d="M76 84h88q5 0 4.4 5l-9.6 66q-.8 5-5.8 5H87q-5 0-5.8-5L71.6 89q-.6-5 4.4-5zM101 86l3.4 72M139 86l-3.4 72M74 84c-8-10 0-22 12-18 0-12 16-16 22-6 4-10 20-10 24 0 6-10 22-6 22 6 12-4 18 8 10 18M107 64a5 5 0 1 0 10 0a5 5 0 1 0 -10 0zM130 70a4 4 0 1 0 8 0a4 4 0 1 0 -8 0zM40 160h160" fill="none" stroke="var(--on-surface)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path><g transform="translate(180 114) rotate(-10) scale(.8)"><path d="M4 0h52a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12V4a4 4 0 0 1 4-4z" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" transform="translate(5 4)"></path><path d="M4 0h52a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12V4a4 4 0 0 1 4-4zM42 4v28" fill="none" stroke="var(--on-surface)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>'],
};
function drawScene(key) {
  return scenes[key]?.[1] ?? drawHomeArt(key);
}
if (typeof library !== "undefined")
  for (const [key, [label]] of Object.entries(scenes))
    library["art." + key] = [7, label, () => drawScene(key)];
