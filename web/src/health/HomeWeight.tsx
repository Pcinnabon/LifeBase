import { Scale } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BodyWeightStats } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { agoText } from '@/workouts/format'
import { useLastWeight } from './useLastWeight'
import { WeightSheet } from './WeightSheet'

/** Today's weight is not recorded yet: the main task (`lead`) or a row under it. */
export function HomeWeight({
  stats,
  lead = false,
}: {
  stats: BodyWeightStats
  lead?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { t: day } = useTranslation('today')
  const [open, setOpen] = useState(false)
  const last = useLastWeight(stats)
  const { latest } = stats
  return (
    <Tone section="health">
      {lead ? (
        <HomeHero
          icon={Scale}
          category={day('health')}
          title={day('weigh')}
          detail={last ?? t('weight.none')}
        >
          <Button
            className={HERO_BUTTON}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            {day('weighNow')}
          </Button>
        </HomeHero>
      ) : (
        <RowButton
          section="health"
          icon={Scale}
          title={day('weigh')}
          detail={
            latest
              ? day('lastWeight', {
                  day: agoText(latest.date, stats.last, i18n.language),
                })
              : t('weight.none')
          }
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      )}
      {open ? (
        <WeightSheet
          today={stats.last}
          hint={last}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </Tone>
  )
}
