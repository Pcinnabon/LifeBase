import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarSearch } from '@/layout/BarSearch'

/** The list is asked once typing pauses. */
const PAUSE_MS = 300

/** The search in a watchlist. What was typed goes to the address after a pause; Back and
 * "Clear" change the address, and the field follows. */
export function ListSearch({
  value,
  onChange,
  cover = false,
}: {
  value: string
  onChange: (query: string) => void
  cover?: boolean
}) {
  const { t } = useTranslation('watchlist')
  const [text, setText] = useState(value)
  const [known, setKnown] = useState(value)
  if (value !== known) {
    setKnown(value)
    if (value !== text.trim()) setText(value)
  }
  useEffect(() => {
    const query = text.trim()
    if (query === value) return undefined
    const timer = setTimeout(() => onChange(query), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text, value, onChange])
  return (
    <BarSearch
      cover={cover}
      label={t('list.search')}
      value={text}
      maxLength={100}
      autoFocus={cover}
      onChange={(event) => setText(event.target.value)}
      onClear={() => setText('')}
    />
  )
}
