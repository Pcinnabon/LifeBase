const style = document.createElement("style");
style.textContent =
  "body *{cursor:text;user-select:text!important} [data-picked]{outline:2px solid #365cff!important;outline-offset:-2px;box-shadow:inset 0 0 0 9999px #476aff25!important}";
document.head.append(style);
let picked;
document.addEventListener("click", (e) => {
  if (getSelection().toString()) return;
  if (
    new URLSearchParams(location.search).has("preview") &&
    !parent.document.body.classList.contains("selecting")
  )
    return;
  const node = e.target.closest("[data-ds],button,a") || e.target;
  picked?.removeAttribute("data-picked");
  picked = node;
  picked?.setAttribute("data-picked", "");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    picked?.removeAttribute("data-picked");
    picked = null;
    getSelection().removeAllRanges();
    if (window !== parent) parent.postMessage({ type: "design-clear" }, "*");
  }
});
