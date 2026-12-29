import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import type { ErrandResponse } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { openedFrom } from '@/layout/goBack'
import { todayIn } from '@/workouts/format'
import { errandAddress } from './addresses'
import { ListState } from './ErrandList'
import { ListPage } from './SectionPage'
import { useErrands, useLabels } from './useErrandData'
import { dayIn, shortDayText } from './words'

/** What was done, skipped and missed, the latest first: all of it, or of one label. */
export function DonePage() {
  const { t } = useTranslation('personal')
  const [params] = useSearchParams()
  const today = todayIn(useCurrentUser().timezone)
  const labels = useLabels()
  const label = params.get('label')
  const list = useErrands({
    view: 'closed',
    ...(label === 'none' ? { unlabelled: true } : {}),
    ...(label && label !== 'none' ? { label_id: label } : {}),
  })
  const name =
    label === 'none'
      ? t('unlabelled.title')
      : labels.items?.find(({ id }) => id === label)?.name
  return (
    <ListPage title={name ? t('done.of', { name }) : t('done.title')}>
      <ListState list={list} none={t('done.none')}>
        <Block rows>
          {list.items.map((errand) => (
            <ClosedRow
              key={errand.id}
              errand={errand}
              today={today}
              labels={!label}
            />
          ))}
        </Block>
      </ListState>
    </ListPage>
  )
}

/** An errand that is over: how it ended, and on which day. */
export function ClosedRow({
  errand,
  today,
  labels = true,
}: {
  errand: ErrandResponse
  today: string
  labels?: boolean
}) {
  const { t, i18n } = useTranslation('personal')
  const location = useLocation()
  const { timezone } = useCurrentUser()
  const { status, closed_by: by, closed_at: at } = errand
  return (
    <RowLink
      to={errandAddress(errand.id)}
      state={openedFrom(location)}
      end={null}
      title={errand.title}
      detail={
        [
          status === 'skipped' || status === 'missed'
            ? t(`done.${status}`)
            : null,
          labels ? errand.labels.map(({ name }) => name).join(', ') : null,
          // Of two friends one did it.
          errand.person || errand.owner ? by?.display_name : null,
        ]
          .filter(Boolean)
          .join(' · ') || null
      }
      value={
        at ? shortDayText(dayIn(at, timezone), today, i18n.language, t) : null
      }
    />
  )
}
