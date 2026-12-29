// Working screens put everything into white blocks: edge to edge on a phone, centred cards
// on a computer. The page renders its parts in a row, this file decides where a block starts.
// Loaded after the page itself.
(() => {
  const heading = ".pf-heading, .hm-title";
  const row =
    ".hm-item, .hm-line, .hm-sort, .sc-card, .card, .jr-label, .pf-row, .events, .rm-row, .rm-setting";
  const own =
    ".jr-panel, .jr-record, .pf-card, .pf-group, .pf-read, .cin-block, .cin-part, .pf-grid";
  const apart = "dialog, .ds-toast, .hm-summary, .ex-ask, .stack > .pf-exit, .pf-versions, .er-quiet, .er-side, .er-go";
  const wraps = ".jr-split, .jr-editor";
  // Loose text and buttons join the block above them.
  const starts = (el, last) => {
    if (!last) return true;
    if (last.matches(heading + ", h1, aside, .bad")) return false;
    if (el.matches(heading)) return true;
    if (el.matches(row))
      return !last.matches(row) && !(last.matches("p") && last.closest("#content"));
    if (el.matches(".app-lead")) return last.matches(".jr-panel");
    if (el.matches(".jr-actions")) return last.matches(row);
    return el.matches(own) && !last.matches(".app-lead");
  };
  const group = (box) => {
    let block, last;
    const menu = box.matches(".pf-layout > .stack:not(.stack ~ .stack)");
    const wide = matchMedia("(min-width: 760px)").matches;
    for (const el of [...box.children]) {
      if (el.matches(apart)) continue;
      if (el.matches(wraps)) {
        // An error above two columns belongs to the first of them.
        if (last?.matches(".bad")) {
          el.firstElementChild.prepend(last);
          if (!block.children.length) block.remove();
        }
        [...el.children].forEach((column) =>
          column.matches(own) ? group(wrap(column)) : group(column),
        );
        el.classList.add("has-blocks");
        block = last = null;
        continue;
      }
      if (!block || (starts(el, last) && !(menu && wide))) {
        block = document.createElement("div");
        block.className = "app-block";
        el.before(block);
      }
      block.append(el);
      last = el;
    }
    box.classList.add("has-blocks");
  };
  const wrap = (el) => {
    const column = document.createElement("div");
    el.before(column);
    column.append(el);
    return column;
  };
  // Pages of one colour, the timer and posters keep their own surface.
  if (document.querySelector("body.one-colour, .jr-layout.timer")) return;
  for (const box of document.querySelectorAll(
    ".jr-content, .pf-layout > .stack, #content > .stack",
  )) {
    if (box.querySelector(":scope > .hm-summary")) continue;
    // Watchlists and films are white blocks already.
    if (box.querySelector(":scope > :is(.movie-cards, .cin-films, .cin-split)")) {
      box.classList.add("has-blocks");
      continue;
    }
    const film = box.querySelector(":scope > .cin-panel");
    if (film && matchMedia("(min-width: 960px)").matches) continue;
    group(film ?? box);
    box.classList.add("has-blocks");
  }
  document.body.classList.toggle(
    "blocks",
    !!document.querySelector(".app-block"),
  );
})();
