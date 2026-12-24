/** The colour of the phone's status bar follows the top bar of the page: it takes the
 * section's colour with it and returns to white. Called when the bar, the colour of the
 * page or the theme changes. */
export function syncStatusBar(): void {
  const bar = document.querySelector('.page-bar')
  const colour = getComputedStyle(bar ?? document.body)
    .getPropertyValue(bar ? '--bar' : '--background')
    .trim()
  if (!colour) return
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', colour)
  }
}
