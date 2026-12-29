import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const base = "/design/mockups/";
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
export const pages = [];
// Only expose known design inputs. Never serve the working tree as a directory.
const routes = new Map();
function expose(url) {
  routes.set(url, resolve(root, "." + url));
  if (url.endsWith(".html")) pages.push(url.slice(base.length));
}
for (const dir of ["", "frames/", "posters/"]) {
  for (const file of readdirSync(import.meta.dirname + "/" + dir)) {
    if (types[extname(file)]) expose(base + dir + file);
  }
}
for (const url of [
  ...Array.from(
    { length: 12 },
    (_, i) =>
      "/web/public/avatars/avatar_" + String(i + 1).padStart(2, "0") + ".svg",
  ),
  "/design/logo.svg",
  "/web/public/favicon.svg",
  "/web/src/styles/tokens.css",
  "/web/src/planner/planner.css",
])
  expose(url);
for (const family of ["unbounded", "golos-text"]) {
  for (const subset of ["latin", "cyrillic"])
    expose(
      "/web/node_modules/@fontsource-variable/" +
        family +
        "/files/" +
        family +
        "-" +
        subset +
        "-wght-normal.woff2",
    );
}
// Boards change while they are drawn, so nothing is kept. A check reads files that do not change.
export function serve(port, cache = "no-store") {
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    if (path === "/")
      return res.writeHead(302, { Location: base + "hub.html" }).end();
    if (path === "/favicon.ico") return res.writeHead(204).end();
    const file = routes.get(path);
    if (!file) return res.writeHead(404).end();
    try {
      const ext = extname(file);
      const body = readFileSync(file);
      res
        .writeHead(200, {
          "Content-Type": types[ext],
          "Cache-Control": cache,
        })
        .end(body);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
  });
  return server.listen(port, "127.0.0.1");
}
if (import.meta.main)
  serve(5175).on("listening", () => console.log("http://127.0.0.1:5175/"));
