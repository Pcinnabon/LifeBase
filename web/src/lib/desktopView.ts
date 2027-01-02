/**
 * Whether a phone shows this page as if it were a computer, for no reason of our own.
 *
 * Chrome on Android chooses between the phone and the desktop view when a navigation
 * starts, and a redirect keeps the choice. Whoever always asks for the desktop view of
 * Google comes back from its sign-in page in that view: the page is 980 wide and its
 * viewport is ignored. A reload chooses again, for our own address (#413).
 *
 * After a reload it is the wish of the member, who has asked for the desktop view here.
 */
export function hasForeignDesktopView(): boolean {
  const isReloaded = performance
    .getEntriesByType('navigation')
    .some((load) => 'type' in load && load.type === 'reload')
  return (
    !isReloaded &&
    window.innerWidth > window.screen.width &&
    // Squeezed to fit the screen. Zooming out on a computer also makes a window wider than
    // its screen, but this scale stays 1 there.
    (window.visualViewport?.scale ?? 1) < 1
  )
}
