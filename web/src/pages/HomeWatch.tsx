import { Clapperboard, Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TitleResponse, WatchlistResponse } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { HERO_BUTTON, HomeHero } from './HomeHero'
import { usePlace } from './useWatchTiles'
import { Poster, WatchDialog } from './WatchDialog'

/** What to go on watching: the main task (`lead`) or a row under it. */
export function HomeWatching({
  lists,
  entry,
  lead = false,
}: {
  lists: WatchlistResponse[]
  entry: TitleResponse
  lead?: boolean
}) {
  const { t } = useTranslation('today')
  const place = usePlace()
  const [open, setOpen] = useState(false)
  return (
    <Tone section="watchlist">
      {lead ? (
        <HomeHero
          icon={Clapperboard}
          category={t('watching')}
          title={entry.title}
          detail={place(entry)}
          media={<Poster entry={entry} className="w-20 self-start" />}
        >
          <Button
            className={HERO_BUTTON}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            {t('openWatching')}
          </Button>
        </HomeHero>
      ) : (
        <RowButton
          section="watchlist"
          media={<Poster entry={entry} />}
          title={t('watching')}
          detail={`${entry.title} · ${place(entry)}`}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      )}
      <WatchDialog
        lists={lists}
        mode="now"
        open={open}
        onOpenChange={setOpen}
      />
    </Tone>
  )
}

/** Watched titles without a rating: always a row, it is never the main task. */
export function HomeUnrated({
  lists,
  count,
}: {
  lists: WatchlistResponse[]
  count: number
}) {
  const { t } = useTranslation('today')
  const [open, setOpen] = useState(false)
  return (
    <Tone section="watchlist">
      <RowButton
        section="watchlist"
        icon={Star}
        title={t('rate')}
        detail={t('unrated', { count })}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <WatchDialog
        lists={lists}
        mode="unrated"
        open={open}
        onOpenChange={setOpen}
      />
    </Tone>
  )
}
