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
  const counts = new Map();
  const journeys = ["auth", "on", "today", "sections", "profile"];
  const fragments = new Map();
  for (const name of pages) {
    await page.goto(base + name);
    const { issues, links, count } = await page.evaluate(async () => {
      const problems = [];
      for (const a of document.links) {
        if (a.origin === location.origin && !(await fetch(a.href)).ok)
          problems.push(a.href);
      }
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
      await page.goto(href);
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
                await document.fonts.ready;
                if (
                  !document.body.innerText.trim() ||
                  document.body.innerText.includes("undefined")
                )
                  return "Empty or missing text";
                if (location.pathname.endsWith("/profile.html")) {
                  for (const el of document.querySelectorAll("[data-ds]")) {
                    if (!Object.hasOwn(library, el.dataset.ds))
                      return "Unknown component " + el.dataset.ds;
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
  console.log(pages.length + " boards and frames verified");
} finally {
  await browser?.close();
  server.close();
}
