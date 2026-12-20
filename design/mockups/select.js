const style = document.createElement("style");
style.textContent =
  "body *{cursor:text;user-select:text!important} [data-picked]{outline:2px solid #365cff!important;outline-offset:-2px;box-shadow:inset 0 0 0 9999px #476aff25!important}";
document.head.append(style);
let picked;
document.addEventListener("click", (e) => {
  if (getSelection().toString()) return;
  let node = e.target.closest("svg")?.parentElement || e.target;
  if (node.closest("button,a")) node = node.closest("button,a");
  picked?.removeAttribute("data-picked");
  picked = node === picked ? null : node;
  picked?.setAttribute("data-picked", "");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    picked?.removeAttribute("data-picked");
    picked = null;
    getSelection().removeAllRanges();
  }
});
