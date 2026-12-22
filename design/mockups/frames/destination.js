// The board that shows a screen. Shared by the frames and the canvases around them.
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
