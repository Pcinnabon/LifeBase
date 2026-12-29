import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/session'
import { nextDay, todayIn } from '@/workouts/format'
import { newAddress } from './addresses'
import { ErrandBlock, ListState } from './ErrandList'
import { ListPage } from './SectionPage'
import { useErrands } from './useErrandData'
import { useFinish } from './useFinish'
import { headingOf } from './words'

/** What comes after today, day by day. */
export function PlansPage() {
  const { t, i18n } = useTranslation('personal')
  const today = todayIn(useCurrentUser().timezone)
  const list = useErrands({ when: 'ahead' })
  const finishing = useFinish()
  const days = [
    ...new Set(
      list.items.map(({ date }) => date).filter((day) => day !== null),
    ),
  ]
  return (
    <ListPage
      title={t('plans.title')}
      place="plans"
      add={{
        label: t('add.tomorrow'),
        to: newAddress({ date: nextDay(today) }),
      }}
    >
      <ListState list={list} none={t('plans.none')}>
        {days.map((day) => (
          <ErrandBlock
            key={day}
            {...headingOf(day, today, i18n.language, t)}
            errands={list.items.filter(({ date }) => date === day)}
            finishing={finishing}
            today={today}
            day
          />
        ))}
      </ListState>
      {finishing.dialog}
    </ListPage>
  )
}
