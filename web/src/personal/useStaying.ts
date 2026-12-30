import { useEffect, useState } from 'react'
import type { ErrandResponse } from '@/api/generated'
import { onRefreshAll } from '@/api/refresh'
import type { useErrands } from './useErrandData'
import { useFinish } from './useFinish'

interface Kept {
  errand: ErrandResponse
  /** What stood under it, so it finds its place again. */
  under: string[]
}

/** The list with what was ticked off here, each in its old place. */
function withKept(open: ErrandResponse[], kept: Kept[]): ErrandResponse[] {
  const items = [...open]
  for (const { errand, under } of kept) {
    // Taken back, it is among the open ones again.
    if (items.some(({ id }) => id === errand.id)) continue
    const next = items.findIndex(({ id }) => under.includes(id))
    items.splice(next < 0 ? items.length : next, 0, errand)
  }
  return items
}

/**
 * A list where "done" is asked about first, and what is done stays in its place, ticked,
 * for as long as the member is on the page. The next visit, or a refresh of the page,
 * shows only what is open.
 */
export function useStaying(list: ReturnType<typeof useErrands>) {
  const [kept, setKept] = useState<Kept[]>([])
  useEffect(() => onRefreshAll(() => setKept([])), [])
  const items = withKept(list.items, kept)
  const finishing = useFinish({
    asks: true,
    onClosed: ({ errand }) => {
      const at = items.findIndex(({ id }) => id === errand.id)
      // What a friend gave does not say how it repeats once it is closed; its row stays as
      // it was.
      const repeat = errand.repeat ?? items[at]?.repeat ?? null
      const under = items.slice(at + 1).map(({ id }) => id)
      setKept((now) => [
        ...now.filter((one) => one.errand.id !== errand.id),
        { errand: { ...errand, repeat }, under },
      ])
    },
  })
  return { list: { ...list, items }, finishing }
}
