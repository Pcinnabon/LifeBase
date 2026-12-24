import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WatchlistResponse } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { HomeUnrated } from './HomeWatch'
import { useUnrated, type Mode } from './useWatchTiles'
import { WatchDialog } from './WatchDialog'

/** The ways to all lists at once on the Watchlists page, until step 11.4 rebuilds it. */
export function HomeCollection({
  lists,
  mode,
}: {
  lists: WatchlistResponse[]
  mode: Mode
}) {
  return mode === 'now' ? <Watching lists={lists} /> : <Unrated lists={lists} />
}

function Watching({ lists }: { lists: WatchlistResponse[] }) {
  const { t } = useTranslation('today')
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('now')}
      </Button>
      <WatchDialog
        lists={lists}
        mode="now"
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

function Unrated({ lists }: { lists: WatchlistResponse[] }) {
  const { t } = useTranslation('today')
  const queries = useUnrated(lists)
  const count = queries.reduce(
    (sum, query) => sum + (query.data?.total ?? 0),
    0,
  )
  if (queries.some((query) => query.isError)) {
    return <p role="alert">{t('failedPart')}</p>
  }
  if (count === 0) return null
  return (
    <Block rows>
      <HomeUnrated lists={lists} count={count} />
    </Block>
  )
}
