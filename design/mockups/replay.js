// Inspect the rendered variant, including drawings inserted after the frame loads.
async function hasMotion(frame) {
  const view = frame.contentWindow;
  if (!view) return false;
  await view.moviesReady;
  if (!frame.isConnected) return false;
  const doc = frame.contentDocument;
  if (!doc?.documentElement) return false;
  if (doc.documentElement.hasAttribute("data-auto-step")) return true;
  // Computed names survive even after a short entrance has already finished.
  return [...doc.querySelectorAll('article,.app-save,.hm-sort,svg[viewBox="0 0 240 180"] *')].some(
    (el) => view.getComputedStyle(el).animationName !== "none",
  );
}
function replay(frame) {
  // The original src stays put when a timed step changes the child location.
  const url = new URL(frame.src);
  url.searchParams.set("preview", "1");
  frame.src = url.href;
}
function watchMotion(frame, button) {
  frame.addEventListener("load", async () => {
    if (await hasMotion(frame)) button.hidden = false;
  });
  button.onclick = () => replay(frame);
}

// A source board can show several devices and themes for the same state.
function addBoardReplay() {
  const canvas = document.getElementById("world");
  const control = document.createElement("button");
  control.textContent = "↻";
  control.title = "Повторить анимацию";
  control.setAttribute("aria-label", control.title);
  control.hidden = true;
  document.getElementById("fit").after(control);
  const refresh = async () => {
    const frames = [...canvas.querySelectorAll("iframe")];
    const flags = await Promise.all(
      frames.map(async (frame) => {
        if (await hasMotion(frame)) frame.dataset.replayable = "true";
        return !!frame.dataset.replayable;
      }),
    );
    if (frames.every((f) => f.isConnected)) {
      control.hidden = !flags.some(Boolean);
      control.onclick = () =>
        frames.forEach((f, i) => {
          if (flags[i]) replay(f);
        });
    }
  };
  canvas.addEventListener(
    "load",
    (e) => {
      if (e.target instanceof HTMLIFrameElement) refresh();
    },
    true,
  );
  new MutationObserver(() => {
    control.hidden = true;
  }).observe(canvas, { childList: true });
  refresh();
}
if (document.getElementById("world") && !document.getElementById("branch"))
  addBoardReplay();
