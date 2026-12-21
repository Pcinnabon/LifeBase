// Review drafts. Shared 240 x 180 illustration grid, round line caps and flat section accents.
const homeArt = {
  Balance: ["Вес и цель","Weight and goal",'<rect x="50" y="30" width="140" height="120" rx="28" fill="var(--paper)"/><path d="M79 56Q120 32 161 56L149 82Q120 68 91 82Z" fill="var(--leaf)"/><path d="M120 76l14-22M88 103v25m64-25v25" stroke-width="5"/><circle cx="182" cy="129" r="23" fill="var(--paper)"/><path d="m171 128 8 8 14-16" stroke-width="4"/>'],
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
    `<g transform="rotate(-12 92 70)"><rect x="62" y="35" width="62" height="73" rx="7" fill="var(--paper)"/><path d="M76 51h32M76 61h18"/><path fill="var(--leaf)" d="m86 72 17 9-17 9z"/></g><g transform="rotate(12 151 75)"><rect x="119" y="43" width="58" height="62" rx="6" fill="var(--leaf)"/><path d="M148 55v26m-13-13h26" stroke="var(--line)"/></g><path fill="var(--paper)" d="M43 108 60 80h9M171 80h9l17 28"/><path fill="var(--leaf)" d="M43 106h47l11 13h38l11-13h47v32q0 6-6 6H49q-6 0-6-6z"/>`,
  ],
  CircleCheck: [
    "На сегодня всё",
    "All done",
    `<circle cx="151" cy="55" r="28" fill="var(--leaf)"/><path d="M151 15v-7m31 17 6-6m3 36h9M110 76q9-12 18-5 11-18 24 0h10"/><path d="M22 133q41-32 110-41 40-5 69 13" fill="var(--paper)"/><path d="M43 143 68 59l26 84M60 101l9-7 11 6" fill="var(--paper)"/><path fill="var(--leaf)" d="M67 60V28q22-9 43 1v30q-22-9-43 1Z"/><path d="m78 43 7 6 13-14" stroke-width="3"/><path d="M120 143q-26-12 15-21 42-9 8-30M167 119l39 10M40 143h149"/>`,
  ],
  WifiOff: [
    "Без сети",
    "Offline",
    `<path fill="var(--paper)" d="M62 92c-40 0-32-47-3-48 7-38 62-37 72-5 33-9 49 41 14 53z"/><path d="M79 60q24-18 49 0M89 70q15-11 29 0M101 80h4"/><path d="M31 145q-3-25 31-25h20m76 0h29q23 0 23 25"/><path d="M68 107h23v26H68zm83 0h23v26h-23z" fill="var(--leaf)"/><path d="M91 114h12m-12 12h12m36-12h12m-12 12h12m-30-18v-9m-5 35-5 8m15-8 5 8"/>`,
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
  Trophy: ["Тренировка засчитана", '<svg data-ds="art.Trophy" width="250" height="188" viewBox="0 0 240 180" aria-hidden="true"><path d="M86 40h68c0 32-14 52-34 56-20-4-34-24-34-56zM91 47h58M116 96v10M124 96v10M113 106h14a3 3 0 0 1 3 3v0a3 3 0 0 1 -3 3h-14a3 3 0 0 1 -3 -3v0a3 3 0 0 1 3 -3zM115 112q0 8-7 12h24q-7-4-7-12M103 124h34a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-34a3 3 0 0 1 -3 -3v-2a3 3 0 0 1 3 -3zM92 150v-14q0-4 4-4h48q4 0 4 4v14M40 150h160M111 62l6 6 12-12" fill="none" stroke="var(--on-surface)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><path d="M84 128C64 116 58 88 66 58M156 128C176 116 182 88 174 58" fill="none" stroke="var(--workouts)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path><g transform="translate(70 118) rotate(-120) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(170 118) rotate(-60) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(64 102) rotate(-105) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(176 102) rotate(-75) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(62 86) rotate(-95) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(178 86) rotate(-85) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(63 70) rotate(-85) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(177 70) rotate(-95) scale(1.3)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.3846153846153846" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(72 116) rotate(-30) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(168 116) rotate(210) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(66 98) rotate(-15) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(174 98) rotate(195) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(64 82) rotate(0) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g><g transform="translate(176 82) rotate(180) scale(1.1)"><path d="M0 0q5-5.5 11 0q-6 5.5-11 0z" fill="none" stroke="var(--workouts)" stroke-width="1.6363636363636362" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>'],
  Tickets: ["Здесь пока пусто", '<svg data-ds="art.Tickets" width="280" height="210" viewBox="0 0 240 180" aria-hidden="true"><path d="M76 84h88q5 0 4.4 5l-9.6 66q-.8 5-5.8 5H87q-5 0-5.8-5L71.6 89q-.6-5 4.4-5z" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" transform="translate(5 4)"></path><path d="M52 45q1.05 5.95 7 7q-5.95 1.05 -7 7q-1.05 -5.95 -7 -7q5.95 -1.05 7 -7zM192 35.1q0.7349999999999999 4.164999999999999 4.8999999999999995 4.8999999999999995q-4.164999999999999 0.7349999999999999 -4.8999999999999995 4.8999999999999995q-0.7349999999999999 -4.164999999999999 -4.8999999999999995 -4.8999999999999995q4.164999999999999 -0.7349999999999999 4.8999999999999995 -4.8999999999999995zM34 104h10" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path><path d="M76 84h88q5 0 4.4 5l-9.6 66q-.8 5-5.8 5H87q-5 0-5.8-5L71.6 89q-.6-5 4.4-5zM101 86l3.4 72M139 86l-3.4 72M74 84c-8-10 0-22 12-18 0-12 16-16 22-6 4-10 20-10 24 0 6-10 22-6 22 6 12-4 18 8 10 18M107 64a5 5 0 1 0 10 0a5 5 0 1 0 -10 0zM130 70a4 4 0 1 0 8 0a4 4 0 1 0 -8 0zM40 160h160" fill="none" stroke="var(--on-surface)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path><g transform="translate(180 114) rotate(-10) scale(.8)"><path d="M4 0h52a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12V4a4 4 0 0 1 4-4z" fill="none" stroke="var(--watchlist)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" transform="translate(5 4)"></path><path d="M4 0h52a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12V4a4 4 0 0 1 4-4zM42 4v28" fill="none" stroke="var(--on-surface)" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"></path></g></svg>'],
};
function drawScene(key) {
  return scenes[key]?.[1] ?? drawHomeArt(key);
}
if (typeof library !== "undefined")
  for (const [key, [label]] of Object.entries(scenes))
    library["art." + key] = [7, label, () => drawScene(key)];
