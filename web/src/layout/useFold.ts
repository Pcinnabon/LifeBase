import { useLayoutEffect, useRef } from 'react'

/** The row of buttons grows by this much while the large name folds (frame.css). */
const ROW_GROWTH = 16
/** The scroll has stopped when nothing moved for this long. */
const REST = 120

/**
 * The large name of a top bar on a phone: it folds into the row of buttons by one pixel
 * for every pixel scrolled and never rests halfway. The bar gives the height it loses
 * back as a margin, so the content follows the finger. `name` undefined turns it off;
 * on a wide screen the name is not drawn (frame.css), so nothing happens there either.
 */
export function useFold(name: string | undefined) {
  const bar = useRef<HTMLElement>(null)
  const big = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const header = bar.current
    const box = big.current
    if (name === undefined || !header || !box) return undefined
    let full = 0
    let way = 0
    let touching = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const clear = () => {
      box.style.height = ''
      header.style.marginBottom = ''
      header.style.removeProperty('--fold')
    }
    const fold = () => {
      if (way <= 0) return
      const part = Math.min(1, Math.max(0, window.scrollY / way))
      header.style.setProperty('--fold', String(part))
      box.style.height = `${full * (1 - part)}px`
      header.style.marginBottom = `${way * part}px`
    }
    const measure = () => {
      clear()
      full = box.offsetHeight
      way = full - ROW_GROWTH
      fold()
    }
    const settle = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const at = window.scrollY
        if (touching || at <= 0 || at >= way) return
        const end = document.documentElement.scrollHeight - window.innerHeight
        window.scrollTo({
          // A page too short to fold the name all the way opens it again.
          top: at < way / 2 || end < way ? 0 : way,
          behavior: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
            .matches
            ? 'auto'
            : 'smooth',
        })
      }, REST)
    }
    const scrolled = () => {
      fold()
      settle()
    }
    const touched = () => {
      touching = true
    }
    const released = () => {
      touching = false
      settle()
    }
    measure()
    const passive = { passive: true }
    window.addEventListener('scroll', scrolled, passive)
    window.addEventListener('resize', measure)
    window.addEventListener('touchstart', touched, passive)
    window.addEventListener('touchend', released)
    window.addEventListener('touchcancel', released)
    return () => {
      clearTimeout(timer)
      clear()
      window.removeEventListener('scroll', scrolled)
      window.removeEventListener('resize', measure)
      window.removeEventListener('touchstart', touched)
      window.removeEventListener('touchend', released)
      window.removeEventListener('touchcancel', released)
    }
  }, [name])
  return { bar, big }
}
