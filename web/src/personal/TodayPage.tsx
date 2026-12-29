import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/session'
import { fullDayText, previousDay, sentence, todayIn } from '@/workouts/format'
import { newAddress } from './addresses'
import { ErrandBlock, ListState } from './ErrandList'
import { ListPage } from './SectionPage'
import { useErrands } from './useErrandData'
import { useFinish } from './useFinish'

/** The errands of today, over them those that should have been done before, and under them
 * what is done already. */
export function TodayPage() {
  const { t, i18n } = useTranslation('personal')
  const today = todayIn(useCurrentUser().timezone)
  const list = useErrands({ when: 'today' })
  const done = useErrands({ view: 'done_today' })
  const finishing = useFinish()
  const late = list.items.filter((one) => one.late)
  const now = list.items.filter((one) => !one.late)
  // A heading that names the day leaves it out of the rows.
  const yesterday = late.every(({ date }) => date === previousDay(today))
  return (
    <ListPage
      title={t('today.title')}
      place="today"
      add={{ label: t('add.today'), to: newAddress({ date: today }) }}
    >
      <ListState
        list={list}
        none={t(done.items.length > 0 ? 'today.allDone' : 'today.none')}
      >
        <ErrandBlock
          late
          title={t(yesterday ? 'today.yesterday' : 'today.late')}
          errands={late}
          finishing={finishing}
          today={today}
          day={yesterday}
        />
        <ErrandBlock
          title={sentence(fullDayText(today, i18n.language), i18n.language)}
          note={now.length}
          errands={now}
          finishing={finishing}
          today={today}
          day
        />
      </ListState>
      {list.first.isSuccess ? (
        <ErrandBlock
          title={t('today.done')}
          errands={done.items}
          finishing={finishing}
          today={today}
          day
        />
      ) : null}
      {finishing.dialog}
    </ListPage>
  )
}
