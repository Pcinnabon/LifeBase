// The board that shows a screen. Shared by the frames and the canvases around them.
function destination(id) {
  const boards = [
    [/^(H1|H2|HOME)(\.|$)/, "today"],
    [/^(PROFILE|P11)(\.|$)/, "profile"],
    [/^(C1|SEC)(\.|$)/, "sections"],
    [/^(A1|A4|AUTH)(\.|$)/, "welcome"],
    [/^ON\./, "onboarding"],
    [/^(W1|W2|W3|WL|TITLE\.delete)(\.|$)/, "movies"],
  ];
  const board = boards.find(([pattern]) => pattern.test(id))?.[1] ?? "journey";
  return board + ".html#" + id;
}
