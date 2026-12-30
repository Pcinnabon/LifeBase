import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { useOnline } from '@/pwa/online'
import { ItemSheet } from './ItemSheet'
import type { Pick } from './pickNow'
import { SOURCE_ICONS, toneOf } from './sources'
import { useItemActions } from './useItemActions'
import { useItemDetail } from './useItemDetail'
import { useMoment } from './useMoment'

/** What leads the day by the plan, as the main task of Today. */
export function PlanHero({
  pick,
  now,
}: {
  pick: Pick
  /** Minutes from midnight. */
  now: number
}) {
  const { item, then } = pick
  const { t } = useTranslation('planner')
  const online = useOnline()
  const from = openedFrom(useLocation())
  const actions = useItemActions()
  const detail = useItemDetail()(item)
  const [open, setOpen] = useState(false)
  const when = useMoment()(pick, now)
  const show = () => setOpen(true)
  return (
    <Tone section={toneOf(item)}>
      <HomeHero
        icon={SOURCE_ICONS[item.source_section]}
        category={when}
        title={item.title}
        detail={[
          item.note,
          detail,
          then?.start
            ? t('home.then', { time: then.start, title: then.title })
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        more={
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-haspopup="dialog"
            aria-label={t('home.options', { name: item.title })}
            onClick={show}
          >
            <Ellipsis />
          </Button>
        }
      >
        {item.completion === 'section' && item.link ? (
          <Button asChild className={HERO_BUTTON}>
            <Link to={item.link} state={from}>
              {t('home.open')}
            </Link>
          </Button>
        ) : (
          <Button
            className={HERO_BUTTON}
            disabled={!online || actions.pending}
            onClick={() => actions.finish(item)}
          >
            {t('home.done')}
          </Button>
        )}
        <Button
          variant="secondary"
          className="max-md:hidden"
          aria-haspopup="dialog"
          onClick={show}
        >
          {t('home.later')}
        </Button>
      </HomeHero>
      {open ? <ItemSheet item={item} onClose={() => setOpen(false)} /> : null}
      {actions.dialog}
    </Tone>
  )
}
