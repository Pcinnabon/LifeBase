const tabs = journeys.map(({ step, title, id }, i) => [
  title.split("|")[0],
  id + " · " + title.split("|")[0],
  step,
  "M" + i,
  "DLight",
  "DDark",
]);
document.documentElement.dataset.states = tabs.length;
