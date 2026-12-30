const componentJump = document.createElement("div");
componentJump.style.cssText =
  "position:fixed;z-index:50;max-width:92vw;background:#202634;color:white;padding:10px 14px;border-radius:9px;box-shadow:0 4px 16px #10111430;font:600 14px/1.5 Segoe UI,sans-serif";
componentJump.className = "component-jump";
componentJump.hidden = true;
document.body.append(componentJump);
function hideJump() {
  componentJump.hidden = true;
}
new MutationObserver(hideJump).observe(document.querySelector("#world"), {
  childList: true,
});
window.addEventListener("resize", hideJump);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideJump();
});
document.addEventListener("pointerdown", (e) => {
  if (!componentJump.contains(e.target)) hideJump();
});
document.addEventListener("scroll", hideJump, true);
window.addEventListener("wheel", hideJump, { passive: true });
window.addEventListener("message", (e) => {
  if (
    !document.body.classList.contains("selecting") ||
    ![...document.querySelectorAll("iframe")].some(
      (f) => f.contentWindow === e.source,
    ) ||
    e.data?.type !== "design-selection" ||
    !Array.isArray(e.data.keys)
  )
    return;
  const modal = document.querySelector("dialog[open]");
  if (modal && modal.querySelector("iframe")?.contentWindow !== e.source)
    return;
  (modal || document.body).append(componentJump);
  const keys = e.data.keys.filter(
    (k) => typeof k === "string" && /^[a-zA-Z0-9_.-]+$/.test(k),
  );
  const links = keys.map((k) => {
    const a = document.createElement("a");
    a.textContent = "DS." + k + " ↗";
    a.href =
      "frames/components.html?theme=" +
      (e.data.theme === "dark" ? "dark" : "light") +
      (["watchlist", "workouts", "health", "expenses", "storage", "personal", "primary"].includes(e.data.tone)
        ? "&tone=" + e.data.tone
        : "") +
      "#DS." +
      k;
    a.target = "_blank";
    a.rel = "noopener";
    a.style.textDecoration = "underline";
    return a;
  });
  const catalogue = document.createElement("a");
  catalogue.href =
    "frames/components.html?theme=" +
    (e.data.theme === "dark" ? "dark" : "light");
  catalogue.textContent = "Все элементы ↗";
  catalogue.target = "_blank";
  catalogue.rel = "noopener";
  links.push(catalogue);
  hideJump();
  if (links.length && Array.isArray(e.data.point)) {
    const frame = [...document.querySelectorAll("iframe")].find(
      (f) => f.contentWindow === e.source,
    );
    const box = frame.getBoundingClientRect(),
      x = box.left + (e.data.point[0] * box.width) / frame.width,
      y = box.top + (e.data.point[1] * box.height) / frame.height;
    componentJump.replaceChildren(
      ...links.map((a, i) => {
        const link = a.cloneNode(true);
        link.style.cssText =
          "color:white;display:block;padding:5px 0;text-decoration:underline";
        link.textContent =
          (a === catalogue ? "" : i ? "Контейнер · " : "Открыть компонент · ") +
          a.textContent;
        return link;
      }),
    );
    componentJump.hidden = false;
    componentJump.style.left =
      Math.max(
        6,
        Math.min(
          innerWidth - componentJump.offsetWidth - 8,
          x - componentJump.offsetWidth / 2,
        ),
      ) + "px";
    componentJump.style.top =
      (y + componentJump.offsetHeight + 52 < innerHeight
        ? y + 32
        : Math.max(6, y - componentJump.offsetHeight - 32)) + "px";
  }
  document
    .querySelector("#hint")
    ?.replaceChildren("Дизайн-система DS1 · ", ...links);
});
