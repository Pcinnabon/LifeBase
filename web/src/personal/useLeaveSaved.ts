import { useEffect, useEffectEvent, useState } from 'react'
import { useLeaveTo } from '@/layout/goBack'

/** Leaves a form once it is saved: only after the page has rendered so, or its guard of
 * unsaved changes would still ask. */
export function useLeaveSaved(to: string) {
  const [saved, setSaved] = useState(false)
  const leave = useLeaveTo()
  const go = useEffectEvent(() => leave(to))
  useEffect(() => {
    if (saved) go()
  }, [saved])
  return { saved, onSaved: () => setSaved(true) }
}
