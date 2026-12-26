/** How much of the page's colour is left under a window: the shade is black at 47 %
 * (`bg-black/47`, the overlay of dialog.tsx and alert-dialog.tsx). */
const LEFT_UNDER_SHADE = 0.53

/** The shades over the page: a window can open another one. */
const shades = new Set<Element>()

/** The colour under the shades. Only a full hex colour, which every token is. */
function shaded(colour: string): string {
  if (shades.size === 0 || !/^#[0-9a-f]{6}$/i.test(colour)) return colour
  const left = LEFT_UNDER_SHADE ** shades.size
  const parts = [1, 3, 5].map((at) =>
    Math.round(parseInt(colour.slice(at, at + 2), 16) * left)
      .toString(16)
      .padStart(2, '0'),
  )
  return `#${parts.join('')}`
}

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
    meta.setAttribute('content', shaded(colour))
  }
}

/** A ref of the shade under a window: the status bar goes dark with the page, and is
 * light again as soon as the window starts to leave. */
export function shadeStatusBar(shade: HTMLElement | null) {
  if (!shade) return undefined
  const set = (open: boolean) => {
    if (open === shades.has(shade)) return
    if (open) shades.add(shade)
    else shades.delete(shade)
    syncStatusBar()
  }
  const follow = () => set(shade.dataset.state !== 'closed')
  follow()
  const states = new MutationObserver(follow)
  states.observe(shade, { attributeFilter: ['data-state'] })
  return () => {
    states.disconnect()
    set(false)
  }
}
