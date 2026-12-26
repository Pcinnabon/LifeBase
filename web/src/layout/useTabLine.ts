import { useEffect, useLayoutEffect, useRef } from 'react'

/** What stays free between the open tab and the edge of the bar. */
const EDGE = 20

/** The width of the line in frame.css: it is stretched to the tab, so only `translate` and
 * `scale` change and the slide stays smooth while the new page is being drawn. */
const LINE_WIDTH = 100

/** Where the line stands in the row of tabs. */
interface Place {
  left: number
  width: number
}

/**
 * The bar that is leaving the screen. The tabs of a section are pages, each with a bar of
 * its own: the new bar takes the line over where the old one left it.
 */
let leaving: { label: string; place: Place; scroll: number } | null = null

function put(line: HTMLElement, { left, width }: Place) {
  line.style.translate = `${left}px`
  line.style.scale = `${width / LINE_WIDTH} 1`
}

/** The same without a slide. The browser has to take the place in before the line may
 * move on from it. */
function putAtOnce(line: HTMLElement, place: Place) {
  line.style.transition = 'none'
  put(line, place)
  line.getBoundingClientRect()
  line.style.transition = ''
}

/**
 * Keeps the open tab (`open`, its number) in sight and a line under it. The line slides
 * to a newly opened tab, also when that tab is another page; the first one appears in
 * place. `room` is what stays free at the right edge.
 */
export function useTabLine(label: string, open: number, room = EDGE) {
  const row = useRef<HTMLElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const place = useRef<Place>(null)

  // Takes the line over and hands it on.
  useLayoutEffect(() => {
    const [nav, mark] = [row.current, line.current]
    if (!nav || !mark) return undefined
    // A line that has a place already keeps it (React may run effects twice).
    if (leaving?.label === label && !place.current) {
      nav.scrollLeft = leaving.scroll
      nav.dataset.moving = ''
      putAtOnce(mark, leaving.place)
      place.current = leaving.place
    }
    return () => {
      if (!place.current) return
      const left = { label, place: place.current, scroll: nav.scrollLeft }
      leaving = left
      // Only for the bar that appears at the same moment.
      requestAnimationFrame(() => {
        if (leaving === left) leaving = null
      })
    }
  }, [label])

  useLayoutEffect(() => {
    const [nav, mark] = [row.current, line.current]
    const tab = nav?.children[open]
    if (!nav || !mark || !tab) return undefined
    const follow = () => {
      const box = tab.getBoundingClientRect()
      const left = box.left - nav.getBoundingClientRect().left + nav.scrollLeft
      const next = { left, width: box.width }
      if (place.current) put(mark, next)
      else putAtOnce(mark, next)
      place.current = next
    }
    follow()
    // A count that has loaded or a font changes the widths of the tabs.
    const sizes = new ResizeObserver(follow)
    for (const child of nav.children) if (child !== mark) sizes.observe(child)
    return () => sizes.disconnect()
  }, [open])

  // A page can open at a tab that lies beyond the edge or under the pinned button.
  useEffect(() => {
    const nav = row.current
    const tab = nav?.children[open]
    if (!nav || !tab) return
    const [edge, box] = [
      nav.getBoundingClientRect(),
      tab.getBoundingClientRect(),
    ]
    const right = edge.right - room
    if (box.right > right) nav.scrollLeft += box.right - right
    else if (box.left < edge.left + EDGE) {
      nav.scrollLeft -= edge.left + EDGE - box.left
    }
    // The first tab is there at once, the row moves smoothly to later ones (frame.css).
    nav.dataset.moving = ''
  }, [open, room])

  return { row, line }
}
