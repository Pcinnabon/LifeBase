import { Clapperboard } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListWatchlists } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import type { ReminderLeadProps, ReminderWindowProps } from '@/reminders/kinds'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { HERO_BUTTON, HomeHero } from './HomeHero'
import { candidates, usePlace, useWatching } from './useWatchTiles'
import { Poster, WatchDialog } from './WatchDialog'

/** Comes with the texts of Watchlists, so Today loads it only when it opens. */
const QuickRateSheet = lazy(async () => {
  const { QuickRateSheet: Sheet } =
    await import('@/watchlist/entries/QuickRate')
  return { default: Sheet }
})

/** What to go on watching, as a row. */
export function WatchingRow() {
  const { t } = useTranslation('reminders')
  const place = usePlace()
  const { lists, entry } = useWatching()
  const [open, setOpen] = useState(false)
  if (!entry) return null
  return (
    <>
      <RowButton
        media={<Poster entry={entry} />}
        title={t('kinds.watchlist.watching.title')}
        detail={`${entry.title} · ${place(entry)}`}
        end={null}
        className="min-w-0 flex-1"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <WatchDialog lists={lists} open={open} onOpenChange={setOpen} />
    </>
  )
}

/** What to go on watching, as the main task. */
export function WatchingLead({ more, later }: ReminderLeadProps) {
  const { t } = useTranslation('reminders')
  const place = usePlace()
  const { lists, entry } = useWatching()
  const [open, setOpen] = useState(false)
  if (!entry) return null
  return (
    <>
      <HomeHero
        icon={Clapperboard}
        category={t('kinds.watchlist.watching.title')}
        title={entry.title}
        detail={place(entry)}
        media={<Poster entry={entry} className="w-20 self-start" />}
        more={more}
        moreOnWide
      >
        <Button
          className={HERO_BUTTON}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {t('kinds.watchlist.watching.action')}
        </Button>
        {later}
      </HomeHero>
      <WatchDialog lists={lists} open={open} onOpenChange={setOpen} />
    </>
  )
}

/** Rating the watched titles that have none, over Today. */
export function RateWindow({ open, onClose }: ReminderWindowProps) {
  const { data } = useListWatchlists(WATCHLISTS_PAGE)
  // Stays after the first opening, so the window can fade out.
  const [loaded, setLoaded] = useState(false)
  if (open && !loaded) setLoaded(true)
  return loaded && data ? (
    <Tone section="watchlist">
      <Suspense>
        <QuickRateSheet
          watchlistIds={candidates(data.items, 'unrated').map(({ id }) => id)}
          open={open}
          onOpenChange={onClose}
        />
      </Suspense>
    </Tone>
  ) : null
}
