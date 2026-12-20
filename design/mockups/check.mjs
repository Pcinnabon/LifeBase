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
  for (const name of pages) {
    await page.goto(base + name);
    const issues = await page.evaluate(async () => {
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
      return problems;
    });
    for (const issue of issues) errors.add(name + " " + issue);
  }
  const counts = { auth: 16, on: 19, today: 28, sections: 26 };
  await Promise.all(
    [390, 1280].map(async (width) => {
      const view = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 800 },
      });
      view.on("pageerror", (e) => errors.add(view.url() + " " + e.message));
      view.on("response", (r) => {
        if (!r.ok()) errors.add(r.status() + " " + r.url());
      });
      for (const [screen, count] of Object.entries(counts)) {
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
