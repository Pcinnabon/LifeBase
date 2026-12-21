function destination(id) {
  const board =
    id === "H1" || id === "HOME.order"
      ? "today"
      : id === "PROFILE.root"
        ? "profile"
        : id === "C1"
          ? "sections"
          : id === "A1" || id === "A4"
            ? "welcome"
            : id.startsWith("W")
              ? "movies"
              : "journey";
  return board + ".html#" + id;
}
const tabs = journeys.map(({ step, title, id }, i) => [
  title.split("|")[0],
  id + " · " + title.split("|")[0],
  step,
  "M" + i,
  "DLight",
  "DDark",
]);
document.documentElement.dataset.states = tabs.length;
