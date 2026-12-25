import { Scale } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetBodyWeightStats } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import type { ReminderLeadProps, ReminderWindowProps } from '@/reminders/kinds'
import { useLastWeight } from './useLastWeight'
import { RECENT } from './weight'
import { WeightSheet } from './WeightSheet'

/** The entry of today's weight, over Today. */
export function WeightWindow({ open, onClose }: ReminderWindowProps) {
  const { data } = useGetBodyWeightStats(RECENT)
  const last = useLastWeight(data)
  return open && data ? (
    <WeightSheet today={data.last} hint={last} onClose={onClose} />
  ) : null
}

/** Today's weight is not recorded yet: the main task, with the last one to compare. */
export function HomeWeight({ more, later }: ReminderLeadProps) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const [open, setOpen] = useState(false)
  const { data } = useGetBodyWeightStats(RECENT)
  const last = useLastWeight(data)
  return (
    <>
      <HomeHero
        icon={Scale}
        category={day('health')}
        title={day('weigh')}
        detail={last ?? (data ? t('weight.none') : undefined)}
        more={more}
      >
        <Button
          className={HERO_BUTTON}
          aria-haspopup="dialog"
          disabled={!data}
          onClick={() => setOpen(true)}
        >
          {day('weighNow')}
        </Button>
        {later}
      </HomeHero>
      <WeightWindow open={open} onClose={() => setOpen(false)} />
    </>
  )
}
