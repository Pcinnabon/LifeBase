// Screen groups share the map's stable identifiers. The canvas renders one state at a time.
const journeys = [];
function groupOf(step, base, back, build) {
  const page = (suffix, title, render, previous = back, options = {}) =>
    journeys.push({
      step,
      base,
      id: base + (suffix ? "." + suffix : ""),
      title,
      render,
      previous,
      ...options,
    });
  build(page);
}
