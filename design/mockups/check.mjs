import { once } from "node:events";
import { createRequire } from "node:module";
import { pages, serve } from "./serve.mjs";
const { chromium } = createRequire(
  new URL("../../web/package.json", import.meta.url),
)("playwright");
const server = serve(0, "max-age=3600");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const base = origin + "/design/mockups/";
const errors = new Set();
const launch = () =>
  chromium.launch(process.platform === "win32" ? { channel: "msedge" } : {});
let browser;
try {
  browser = await launch();
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.add(page.url() + " " + e.message));
  page.on("response", (r) => {
    if (!r.ok()) errors.add(r.status() + " " + r.url());
  });
  // Every current canvas must resolve a real selection into a catalogue sample.
  for (const [board, selector] of [
    ["welcome", "[data-ds=brand]"],
    ["onboarding", "[data-ds=brand]"],
    ["today", "[data-ds]"],
    ["sections", "[data-ds]"],
    ["profile", "[data-ds]"],
    ["movies", "[data-ds='cinema.list']"],
    ["journey", "[data-ds='journey.record']"],
  ]) {
    await page.goto(
      base +
        board +
        ".html" +
        (board === "journey" ? "#TITLE.add.preview" : ""),
    );
    await page.locator("#pick").click();
    await page
      .frameLocator("iframe")
      .first()
      .locator(selector)
      .first()
      .evaluate(
        (el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true })),
        null,
        { timeout: 5000 },
      );
    const href = await page
      .locator("#hint a[href*='#DS.']")
      .first()
      .getAttribute("href", { timeout: 4000 });
    await page.goto(new URL(href, base).href);
    await page.waitForFunction(
      () => document.getElementById(location.hash.slice(1)) !== null,
      null,
      { timeout: 4000 },
    );
  }
  await page.goto(base + "movies.html#W2.rating");
  const rating = page
    .frameLocator("iframe")
    .first()
    .locator(".jr-scale button")
    .nth(6);
  const bounds = await rating.boundingBox({ timeout: 5000 });
  await page.mouse.click(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.waitForURL("**/movies.html#W2.rating.chosen", { timeout: 3000 });
  await page
    .frameLocator("iframe")
    .first()
    .locator(".jr-scale button[aria-pressed=true]:disabled")
    .filter({ hasText: "7" })
    .waitFor({ timeout: 2000 });
  await page.waitForURL("**/movies.html#W2.rating.next", { timeout: 3000 });
  // Each illustration moves once, then settles on the reviewed drawing.
  for (const reducedMotion of ["no-preference", "reduce"]) {
    await page.emulateMedia({ reducedMotion });
    await page.goto(base + "frames/DS7Lightru.html");
    const moving = await page
      .locator("main svg")
      .evaluateAll((drawings) =>
        drawings.map((svg) => svg.getAnimations({ subtree: true }).length > 0),
      );
    if (
      moving.length !== 17 ||
      moving.some((value) => value !== (reducedMotion === "no-preference"))
    )
      throw Error("Unexpected illustration motion: " + moving);
    await page.goto(base + "frames/components.html");
    const long = await page.evaluate(() =>
      document
        .getAnimations()
        .filter(
          (motion) =>
            motion.effect.target?.closest("svg") &&
            motion.effect.getComputedTiming().endTime > 3000,
        )
        .map((motion) => motion.effect.target.closest("svg").dataset.ds),
    );
    if (long.length) throw Error("A drawing moves for over 3 s: " + long);
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(base + "flows.html#first-list/mobile/dark/ru");
  const emptyList = page
    .locator("article")
    .filter({ hasText: "W1.empty-MD-RU" })
    .first();
  const filmArt = 'svg[data-ds="art.MovieNight"]';
  await page.locator("header .pick").click();
  await emptyList
    .frameLocator("iframe")
    .locator(filmArt)
    .click({ timeout: 5000 });
  const jump = page.locator('.component-jump a[href*="#DS.art.MovieNight"]');
  await jump.waitFor({ timeout: 3000 });
  const [sample] = await Promise.all([
    page.waitForEvent("popup"),
    jump.click(),
  ]);
  await sample.locator("section.current").waitFor({ timeout: 5000 });
  if (
    !(await sample.locator("section.current svg").evaluate((el) => {
      const css = getComputedStyle(el);
      return (
        document.documentElement.className === "dark" &&
        css.getPropertyValue("--leaf") === css.getPropertyValue("--watchlist")
      );
    }))
  )
    throw Error("Wrong illustration in catalogue");
  await sample.evaluate(() => {
    const samples = new Map();
    for (const [key, [, , render]] of Object.entries(library)) {
      // Text and instance IDs can differ without changing the component.
      const markup = render()
        .replace(/(data-ds|id)="[^"]*"/g, "")
        .replace(/>[^<>]+</g, "><");
      if (samples.has(markup))
        throw Error("Duplicate samples: " + samples.get(markup) + ", " + key);
      samples.set(markup, key);
    }
  });
  await sample.close();
  await page.locator("header .pick").click();
  await emptyList.locator(".preview").click();
  await page.locator("dialog .pick").click();
  await page.frameLocator("dialog iframe").locator(filmArt).click();
  await page
    .locator("dialog .component-jump a")
    .first()
    .waitFor({ timeout: 3000 });
  await page.locator("#close").click();
  await page.locator("header .pick").click();
  await page.goto(base + "flows.html#login/mobile/light/ru");
  const loading = page
    .locator("article")
    .filter({ hasText: "A1.loading-ML-RU" });
  // Signing in opens Today by itself. Replay starts from Google again.
  const waitForSignIn = (path) =>
    page.waitForFunction(
      (path) => {
        const { pathname, search } =
          document.querySelectorAll("article iframe")[1].contentWindow.location;
        return (pathname + search).includes(path);
      },
      path,
      { timeout: 5000 },
    );
  await waitForSignIn("/today.html?state=0");
  await loading.locator(".restart").click();
  await waitForSignIn("/auth.html?pick=1&preview=1&state=4");
  await loading.locator(".preview").click();
  await page.locator("#again .restart").click();
  await page.locator("#close").click();
  await page.goto(base + "flows.html#name/mobile/light/ru");
  await page.locator("#desktop").click();
  await page.locator("#theme").click();
  await page.locator("#lang").click();
  // Only the board where Save appears moves.
  await page
    .locator("article")
    .filter({ hasText: "PROFILE.data.name-DD-EN" })
    .locator(".restart")
    .waitFor({ timeout: 5000 });
  if ((await page.locator("article .restart:visible").count()) !== 1)
    throw Error("Static profile screens have a replay control");
  const variant = "PROFILE.data.name-DD-EN";
  const card = page.locator("article").filter({ hasText: variant });
  await card.locator(".preview").click({ timeout: 5000 });
  if ((await page.locator("#copy").textContent()).trim() !== variant)
    throw Error("Incorrect scenario ID");
  await page.locator("#close").click();
  await page.locator("input").fill("W1.empty-ML-RU");
  await page.locator("nav a").first().click();
  if (
    !(await page.locator("article").first().innerText()).includes(
      "W1.empty-ML-RU",
    )
  )
    throw Error(
      "Scenario search did not restore the device, theme and language",
    );
  await page.locator("#branch").click();
  await page.locator("#fit").click();
  await page.goto(base + "flows.html#catalog/mobile/light/ru");
  const targets = await page.evaluate(() => active.nodes.map((n) => n.id));
  if (
    targets.join(" ") !== "C1.empty TRAIN.today.empty W1.empty Z.weight.empty"
  )
    throw Error("Unexpected section destinations: " + targets);
  await page.locator("input").fill("SEC.pending-ML-RU");
  const results = page.locator("nav a");
  if (
    (await results.count()) !== 1 ||
    !(await results.getAttribute("href")).startsWith("#weight/")
  )
    throw Error("Saving weight must only appear under Health");
  await results.click();
  const pending = page
    .locator("article")
    .filter({ hasText: "SEC.pending-ML-RU" })
    .first();
  await pending
    .frameLocator("iframe")
    .locator("[aria-busy=true]:disabled")
    .waitFor({ timeout: 5000 });
  await pending.locator(".preview").click();
  if (
    !(await page.locator("#original").getAttribute("href")).endsWith(
      "#Z.weight.pending",
    )
  )
    throw Error("Wrong weight preview source");
  await page.locator("#close").click();
  await page.goto(base + "map.html");
  const gaps = await page.evaluate(() =>
    Object.keys(screens).filter(
      (key) => screens[key][0] >= 16 && !(key in current),
    ),
  );
  if (gaps.length) throw Error("Missing boards: " + gaps.join(", "));
  const counts = new Map();
  const journeys = [
    "auth",
    "on",
    "today",
    "sections",
    "profile",
    "movies",
    "journey",
  ];
  const fragments = new Map();
  for (const name of pages) {
    await page.goto(base + name);
    const { issues, links, count } = await page.evaluate(async () => {
      const problems = [];
      for (const a of document.links) {
        if (a.origin === location.origin && !(await fetch(a.href)).ok)
          problems.push(a.href);
      }
      await window.moviesReady;
      await document.fonts.ready;
      const families = new Set([...document.fonts].map((face) => face.family));
      if (!families.size) problems.push("No font faces");
      for (const family of families) {
        for (const sample of ["A", "\u0410"]) {
          const faces = await document.fonts.load("16px " + family, sample);
          if (!faces.length || faces.some((face) => face.status !== "loaded"))
            problems.push(family);
        }
      }
      if (
        !document.body.innerText.trim() &&
        !document.querySelector("iframe,svg")
      )
        problems.push("Empty page");
      return {
        issues: problems,
        links: [...document.links]
          .filter((a) => a.origin === location.origin && a.hash)
          .map((a) => a.href),
        count: Number(document.documentElement.dataset.states),
      };
    });
    for (const href of links) {
      const url = new URL(href);
      const id = decodeURIComponent(url.hash.slice(1));
      url.hash = "";
      if (!fragments.has(url.href)) fragments.set(url.href, new Set());
      fragments.get(url.href).add(id);
    }
    const screen = journeys.find((key) => name === "frames/" + key + ".html");
    if (screen) {
      if (!Number.isSafeInteger(count) || count < 1)
        throw Error(name + ": missing or invalid state count");
      counts.set(screen, count);
    }
    for (const issue of issues) errors.add(name + " " + issue);
  }
  if (counts.size !== journeys.length) throw Error("Missing journey frame");
  for (const [url, ids] of fragments) {
    await page.goto(url);
    const missing = await page.evaluate(
      (ids) => ids.filter((id) => !document.getElementById(id)),
      [...ids],
    );
    for (const id of missing) {
      // The journey map renders only the requested path.
      const href = url + "#" + encodeURIComponent(id);
      await page.goto(new URL(href, base).href);
      await page
        .waitForFunction((id) => !!document.getElementById(id), id, {
          timeout: 1000,
        })
        .catch(() => errors.add("Missing anchor " + href));
    }
  }
  if (errors.size) throw Error([...errors].join("\n"));
  await Promise.all(
    // Every width, language and theme. Each has its own browser: pages of one share its processes.
    [390, 1280]
      .flatMap((width) => ["ru", "en"].map((lang) => [width, lang]))
      .flatMap((variant) =>
        ["light", "dark"].map((theme) => [...variant, theme]),
      )
      .map(async ([width, lang, theme]) => {
        await using own = await launch();
        const view = await own.newPage({
          viewport: { width, height: width === 390 ? 844 : 800 },
        });
        view.on("pageerror", (e) => errors.add(view.url() + " " + e.message));
        view.on("response", (r) => {
          if (!r.ok()) errors.add(r.status() + " " + r.url());
        });
        for (const [screen, count] of counts) {
          for (let state = 0; state < count; state++) {
            const path =
              "frames/" +
              screen +
              ".html?pick&state=" +
              state +
              "&lang=" +
              lang +
              "&theme=" +
              theme;
            await view.goto(base + path);
            const issue = await view.evaluate(async () => {
              await window.moviesReady;
              await document.fonts.ready;
              if (
                !document.body.innerText.trim() ||
                document.body.innerText.includes("undefined")
              )
                return "Empty or missing text";
              if (/\/(profile|movies|journey)\.html$/.test(location.pathname)) {
                for (const svg of document.querySelectorAll(
                  'svg[data-ds^="art."]',
                )) {
                  const css = getComputedStyle(svg);
                  const tone =
                    svg.closest(".jr-layout")?.classList[1] ?? "primary";
                  const key = svg.dataset.ds;
                  // Outline drawings carry their own section colour.
                  const outline = {
                    "art.Tickets": "watchlist",
                    "art.Trophy": "workouts",
                  }[key];
                  const role = outline ?? tone;
                  const color = svg.querySelector(
                    outline
                      ? `[stroke="var(--${outline})"]`
                      : '[fill="var(--leaf)"]',
                  );
                  if (
                    !color ||
                    (!outline &&
                      css.getPropertyValue("--leaf") !==
                        css.getPropertyValue(
                          // The plan of the day is LifeBase itself, not a section.
                          ["primary", "brand"].includes(role)
                            ? "--art-primary"
                            : "--" + role,
                        ))
                  )
                    return "Wrong colour for " + key + " in " + role;
                }
                for (const el of document.querySelectorAll("[data-ds]")) {
                  if (!Object.hasOwn(library, el.dataset.ds))
                    return "Unknown component " + el.dataset.ds;
                }
                if (location.pathname.endsWith("/journey.html")) {
                  for (const el of document.querySelectorAll("[data-jump]")) {
                    const to = el.dataset.jump;
                    if (
                      destination(to).startsWith("journey.") &&
                      !journeys.some((item) => item.id === to)
                    )
                      return "Broken link " + to;
                  }
                }
                const destructive = document.querySelector(".pf-delete");
                if (destructive) {
                  const probe = document.createElement("button");
                  probe.className = "pf-delete";
                  document.body.append(probe);
                  const expected = getComputedStyle(probe);
                  const actual = getComputedStyle(destructive);
                  if (
                    expected.backgroundColor !== actual.backgroundColor ||
                    expected.color !== actual.color
                  )
                    return "Destructive action changed colours";
                  probe.remove();
                }
                const dialog = document.querySelector("dialog");
                if (
                  dialog &&
                  document.activeElement !== dialog.querySelector("h1")
                )
                  return "Missing dialog focus";
              }
              if (location.pathname.endsWith("/movies.html")) {
                const search = [
                  ...document.querySelectorAll(".app-search input"),
                ].find((input) => input.offsetWidth);
                if (search && search.offsetWidth < 135)
                  return "Search field squeezed by actions";
                for (const row of document.querySelectorAll(".cin-film")) {
                  const poster = row.querySelector(".shot");
                  if (poster.offsetHeight + 24 > row.clientHeight)
                    return "Poster outside row";
                }
                const actions = document.querySelector(".cin-apply");
                if (
                  actions &&
                  actions.getBoundingClientRect().bottom > innerHeight + 1
                )
                  return "Filter actions off screen";
                for (const image of document.images)
                  if (
                    !(await image.decode().then(
                      () => image.naturalWidth,
                      () => 0,
                    ))
                  )
                    return "Missing movie asset " + image.src;
              }
              // A page of its own, like the welcome page, has the mark and no bar.
              const alone =
                /\/(auth|on)\.html$/.test(location.pathname) ||
                document.body.classList.contains("entry");
              const bars = document.querySelectorAll(".app-bar");
              if (bars.length !== (alone ? 0 : 1))
                return "Unexpected number of top bars: " + bars.length;
              if (document.documentElement.scrollWidth > innerWidth + 2)
                return "Page overflow";
              for (const el of document.querySelectorAll("button,.stack")) {
                if (el.clientWidth && el.scrollWidth > el.clientWidth + 2)
                  return "Clipped " + el.tagName;
              }
            });
            if (issue) errors.add(width + " " + path + " " + issue);
          }
        }
      }),
  );
  if (errors.size) throw Error([...errors].join("\n"));
  console.log([...counts.entries()], "states per variant");
  console.log(pages.length + " boards and frames verified");
} finally {
  await browser?.close();
  server.close();
}
