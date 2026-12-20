// Review drafts. Shared 240 x 180 illustration grid, round line caps and flat section accents.
const homeArt = {
  MovieNight: [
    "{{ru.pervyj_kinospisok}}",
    "First watchlist",
    `<rect x="46" y="43" width="148" height="94" rx="12" fill="var(--paper)"/><path d="M46 65h148M46 116h148M64 43v22m25-22v22m25-22v22m25-22v22m25-22v22M64 116v21m25-21v21m25-21v21m25-21v21m25-21v21"/><circle cx="120" cy="90" r="34" fill="var(--leaf)"/><path d="M112 75v30l23-15z" fill="var(--paper)"/>`,
  ],
  Inbox: [
    "{{ru.vyberite_razdely}}",
    "Choose sections",
    `<g transform="rotate(-12 92 70)"><rect x="62" y="35" width="62" height="73" rx="7" fill="var(--paper)"/><path d="M76 51h32M76 61h18"/><path fill="var(--leaf)" d="m86 72 17 9-17 9z"/></g><g transform="rotate(12 151 75)"><rect x="119" y="43" width="58" height="62" rx="6" fill="var(--leaf)"/><path d="M148 55v26m-13-13h26" stroke="var(--line)"/></g><path fill="var(--paper)" d="M43 108 60 80h9M171 80h9l17 28"/><path fill="var(--leaf)" d="M43 106h47l11 13h38l11-13h47v32q0 6-6 6H49q-6 0-6-6z"/>`,
  ],
  CircleCheck: [
    "{{ru.na_segodnya_vsyo}}",
    "All done",
    `<circle cx="151" cy="55" r="28" fill="var(--leaf)"/><path d="M151 15v-7m31 17 6-6m3 36h9M110 76q9-12 18-5 11-18 24 0h10"/><path d="M22 133q41-32 110-41 40-5 69 13" fill="var(--paper)"/><path d="M43 143 68 59l26 84M60 101l9-7 11 6" fill="var(--paper)"/><path fill="var(--leaf)" d="M67 60V28q22-9 43 1v30q-22-9-43 1Z"/><path d="m78 43 7 6 13-14" stroke-width="3"/><path d="M120 143q-26-12 15-21 42-9 8-30M167 119l39 10M40 143h149"/>`,
  ],
  WifiOff: [
    "{{ru.bez_seti}}",
    "Offline",
    `<path fill="var(--paper)" d="M62 92c-40 0-32-47-3-48 7-38 62-37 72-5 33-9 49 41 14 53z"/><path d="M79 60q24-18 49 0M89 70q15-11 29 0M101 80h4"/><path d="M31 145q-3-25 31-25h20m76 0h29q23 0 23 25"/><path d="M68 107h23v26H68zm83 0h23v26h-23z" fill="var(--leaf)"/><path d="M91 114h12m-12 12h12m36-12h12m-12 12h12m-30-18v-9m-5 35-5 8m15-8 5 8"/>`,
  ],
  CircleAlert: [
    "{{ru.nedostupno}}",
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
