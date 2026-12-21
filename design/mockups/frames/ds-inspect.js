function componentFor(node) {
  const host = node.closest("[data-ds]");
  if (host?.dataset.ds === "pending.health") return "pending.health";
  if (host?.dataset.ds === "sort.disabled") return "sort.disabled";
  if (host?.matches(".pf-delete")) return host.dataset.ds;
  if (host?.dataset.ds.startsWith("journey.")) return host.dataset.ds;
  if (host?.matches("button:disabled"))
    return host.getAttribute("aria-busy") === "true"
      ? "button.pending"
      : "button.disabled";
  if (host?.querySelector("[aria-invalid=true]") && host.matches("label"))
    return "input.invalid";
  if (node.matches(".pf-bar h1")) return "text.title";
  if (host && host.tagName !== "DIALOG") return host.dataset.ds;
  if (node.closest("h1")) return "text.title";
  if (node.closest("p"))
    return node.closest(".bad")
      ? "text.error"
      : node.closest(".good")
        ? "text.success"
        : "text.body";
  return host?.dataset.ds;
}
document.addEventListener("click", (event) => {
  if (
    !new URLSearchParams(location.search).has("pick") ||
    getSelection().toString()
  )
    return;
  const key = componentFor(event.target);
  const keys = [
    key,
    ...([
      "/sections.html",
      "/profile.html",
      "/movies.html",
      "/journey.html",
    ].some((path) => location.pathname.endsWith(path))
      ? [...event.composedPath()].map((el) => el.dataset?.ds)
      : [event.target.closest("dialog")?.dataset.ds]),
  ].filter((k) => Object.hasOwn(library, k));
  const { left, top, width, height } = event.target.getBoundingClientRect();
  parent.postMessage(
    {
      point: [left + width / 2, top + height / 2],
      type: "design-selection",
      keys: [...new Set(keys)],
      theme: document.documentElement.className,
      tone: document.querySelector(".jr-layout")?.classList[1],
    },
    "*",
  );
  if (event.target.closest("label,a,button")) event.preventDefault();
});
