import { once } from "node:events";
import { createRequire } from "node:module";
import { pages, serve } from "./serve.mjs";
const { chromium } = createRequire(
  new URL("../../web/package.json", import.meta.url),
)("playwright");
const server = serve(0);
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const base = origin + "/design/mockups/";
const errors = new Set();
let browser;
try {
  browser = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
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
      base + board + ".html" + (board === "journey" ? "#TITLE.rate" : ""),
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
  await page.goto(base + "journey.html#TITLE.rate");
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
  await page.waitForURL("**/journey.html#TITLE.rate.chosen", { timeout: 3000 });
  await page
    .frameLocator("iframe")
    .first()
    .locator(".jr-scale button[aria-pressed=true]:disabled")
    .filter({ hasText: "7" })
    .waitFor({ timeout: 2000 });
  await page.waitForURL("**/journey.html#TITLE.rate.next", { timeout: 3000 });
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
      moving.length !== 11 ||
      moving.some((value) => value !== (reducedMotion === "no-preference"))
    )
      throw Error("Unexpected illustration motion: " + moving);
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
  const waitForAuthState = (state) =>
    page.waitForFunction(
      (state) =>
        new URLSearchParams(
          document.querySelectorAll("article iframe")[1].contentWindow.location
            .search,
        ).get("state") === state,
      state,
      { timeout: 5000 },
    );
  await waitForAuthState("15");
  await loading.locator(".restart").click();
  await waitForAuthState("4");
  await loading.locator(".preview").click();
  await page.locator("#again .restart").click();
  await page.locator("#close").click();
  await page.goto(base + "flows.html#name/mobile/light/ru");
  await page.locator("#desktop").click();
  await page.locator("#theme").click();
  await page.locator("#lang").click();
  if (await page.locator("article .restart:visible").count())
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
    [390, 1280].map(async (width) => {
      const view = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 800 },
      });
      view.on("pageerror", (e) => errors.add(view.url() + " " + e.message));
      view.on("response", (r) => {
        if (!r.ok()) errors.add(r.status() + " " + r.url());
      });
      for (const [screen, count] of counts) {
        for (const lang of ["ru", "en"])
          for (const theme of ["light", "dark"]) {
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
                if (
                  /\/(profile|movies|journey)\.html$/.test(location.pathname)
                ) {
                  for (const svg of document.querySelectorAll(
                    'svg[data-ds^="art."]',
                  )) {
                    const css = getComputedStyle(svg);
                    const tone = svg.closest(".cin-source")
                      ? "watchlist"
                      : (svg.closest(".jr-layout")?.classList[1] ?? "primary");
                    const key = svg.dataset.ds;
                    const role = key === "art.Tickets" ? "watchlist" : tone;
                    const color =
                      key === "art.Tickets"
                        ? svg.querySelector('[stroke="var(--watchlist)"]')
                        : svg.querySelector('[fill="var(--leaf)"]');
                    if (
                      !color ||
                      (key !== "art.Tickets" &&
                        css.getPropertyValue("--leaf") !==
                          css.getPropertyValue("--" + role))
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
                  const search = document.querySelector(" .cin-search input");
                  if (search?.offsetWidth && search.offsetWidth < 135)
                    return "Search field squeezed by actions";
                  const row = document.querySelectorAll(
                    '[data-ds="cinema.desktopRow"]',
                  )[1];
                  if (
                    row &&
                    (row.children[1].offsetHeight !== row.clientHeight ||
                      getComputedStyle(row).overflow !== "hidden")
                  )
                    return "Poster outside row";
                  if (
                    search &&
                    !document.querySelector('[data-jump="WL.filters"]')
                  )
                    return "Filter entry missing";
                  if (
                    document.querySelector(".cin-block") &&
                    getComputedStyle(document.querySelector(".cin-block"))
                      .marginTop !== "0px"
                  )
                    return "Extra filter margin";
                  const header = document.querySelector(".cin-source header");
                  if (header && header.scrollWidth > header.clientWidth + 1)
                    return "Clipped title or search";
                  const actions = document.querySelector(".cin-actions");
                  if (
                    actions &&
                    actions.getBoundingClientRect().bottom > innerHeight
                  )
                    return "Filter actions off screen";
                  const selected = document.querySelector(
                    '[data-ds="cinema.desktopRowSelected"]',
                  );
                  if (selected && innerWidth < 960 && selected.offsetWidth)
                    return "List visible behind phone details";
                  for (const image of document.images)
                    if (
                      !(await image.decode().then(
                        () => image.naturalWidth,
                        () => 0,
                      ))
                    )
                      return "Missing movie asset " + image.src;
                }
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
      }
    }),
  );
  if (errors.size) throw Error([...errors].join("\n"));
  console.log([...counts.entries()], "states per variant");
  // Render both versions in the same browser without storing bitmap copies.
  const screenshot = async (file) => {
    await page.goto(base + "frames/" + file);
    await page.evaluate(async () => {
      await window.moviesReady;
      document
        .querySelectorAll('span[style*="pointer-events: none"]')
        .forEach((el) => {
          if (/^\d+$/.test(el.textContent)) el.remove();
        });
      await document.fonts.ready;
    });
    // Apply the current section role only to the old reference's ticket ink.
    // Compare the full drawing, including the outlines, with the live frame.
    if (file === "BLineOkS3Dark.html") {
      await page.addStyleTag({ url: origin + "/web/src/styles/tokens.css" });
      const ink = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.className = "dark";
        document.body.append(probe);
        const value = getComputedStyle(probe).getPropertyValue("--watchlist");
        probe.remove();
        return value;
      });
      if (!ink) throw Error("Missing watchlist role");
      await page
        .locator('svg[width="280"] [stroke="#E02937"]')
        .evaluateAll((paths, ink) => {
          if (!paths.length) throw Error("Missing ticket reference");
          paths.forEach((path) => path.setAttribute("stroke", ink));
        }, ink);
    }
    // The section frame changed after the review: the phone lost its bottom bar and the
    // computer got the shared menu. Bring the old reference to the same frame.
    if (!file.startsWith("movies.html"))
      await page.evaluate(() => {
        const board = document.querySelector("body > div");
        if (innerWidth === 390) board.lastElementChild.remove();
        else board.firstElementChild.style.width = "224px";
      });
    // Exclude that menu, the header actions, quick rating, search controls, status
    // counters and poster seam, keeping the rest pixel-exact.
    await page.evaluate(() => {
      const mask = (x, y, w, h) => {
        const overlay = document.createElement("div");
        overlay.style.cssText = `position:fixed;z-index:1000;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:black`;
        document.body.append(overlay);
      };
      if (innerWidth === 390) {
        mask(0, 103, 390, 48);
        mask(200, 201, 190, 36);
        mask(326, 44, 64, 56);
      } else {
        mask(0, 0, 224, 800);
        mask(607, 10, 673, 80);
        mask(224, 90, 660, 62);
        mask(251, 153, 66, 534);
        // Rounded corners at the bottom of the panel differ by 2 levels of 255.
        mask(884, 762, 368, 8);
      }
    });
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    );
    return page.screenshot();
  };
  for (const [width, state, light, dark] of [
    [390, 6, "BLineOkS4Light", "BLineOkS4Dark"],
    [390, 9, "BLineOkS3Light", "BLineOkS3Dark"],
    [1280, 18, "BDeskW2Light", "BDeskW2"],
  ]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    for (const [theme, sheet] of [
      ["light", light],
      ["dark", dark],
    ]) {
      const reference = await screenshot(sheet + ".html");
      const actual = await screenshot(
        "movies.html?state=" + state + "&theme=" + theme,
      );
      if (!reference.equals(actual))
        throw Error("Watchlist differs from " + sheet);
    }
  }
  console.log(pages.length + " boards and frames verified");
} finally {
  await browser?.close();
  server.close();
}
