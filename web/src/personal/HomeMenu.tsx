import {
  CalendarDays,
  Inbox,
  Plus,
  Sun,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { useGetErrandHome } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton, RowLink } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { previousDay, todayIn } from '@/workouts/format'
import { GIVEN, labelAddress, PLANS, TODAY, UNLABELLED } from './addresses'
import { LABEL_ICONS } from './icons'
import { NEW_LABEL } from './LabelView'
import { useLabels } from './useErrandData'
import { useView } from './useView'
import { shortDayText } from './words'

/** A row of the first page; a label is named by its id. */
export type MenuPlace =
  'today' | 'plans' | 'given' | 'unlabelled' | { label: string }

/** Where the errands are: by day, with friends, and by label. */
export function HomeMenu({ place }: { place?: MenuPlace }) {
  const { t, i18n } = useTranslation('personal')
  const online = useOnline()
  const { open } = useView()
  const today = todayIn(useCurrentUser().timezone)
  const home = useGetErrandHome()
  const labels = useLabels()
  if (!home.data || !labels.items) {
    const error = home.error ?? labels.error
    return error ? (
      <LoadFailed error={error} onRetry={() => void home.refetch()} />
    ) : (
      <PageLoading shape="rows" />
    )
  }
  const { data } = home
  const current = typeof place === 'object' ? place.label : place
  return (
    <>
      <Block rows>
        <Place
          icon={Sun}
          to={TODAY}
          title={t('today.title')}
          count={data.today}
          detail={
            data.late > 0
              ? t(
                  data.late_on === previousDay(today)
                    ? 'home.yesterday'
                    : 'home.late',
                  { count: data.late },
                )
              : null
          }
          current={current === 'today'}
        />
        <Place
          icon={CalendarDays}
          to={PLANS}
          title={t('plans.title')}
          count={data.ahead}
          detail={
            data.ahead_on
              ? t('home.next', {
                  day: shortDayText(data.ahead_on, today, i18n.language, t),
                })
              : null
          }
          current={current === 'plans'}
        />
        <Place
          icon={UsersRound}
          to={GIVEN}
          title={t('given.title')}
          count={data.given + data.asked}
          detail={
            data.asked_by
              ? t('home.asked', { name: data.asked_by.display_name })
              : null
          }
          current={current === 'given'}
        />
      </Block>
      <Block rows title={t('labels.title')}>
        {labels.items.map(({ id, name, icon, open_count: count }) => (
          <Place
            key={id}
            icon={LABEL_ICONS[icon]}
            to={labelAddress(id)}
            title={name}
            count={count}
            current={current === id}
          />
        ))}
        <Place
          icon={Inbox}
          to={UNLABELLED}
          title={t('unlabelled.title')}
          count={data.unlabelled}
          current={current === 'unlabelled'}
        />
        {online ? (
          <RowButton
            plain
            icon={Plus}
            end={null}
            title={t('labels.new')}
            onClick={() => open(NEW_LABEL)}
          />
        ) : null}
      </Block>
    </>
  )
}

function Place({
  count,
  current,
  ...row
}: {
  icon: LucideIcon
  to: string
  title: string
  detail?: string | null
  count: number
  current: boolean
}) {
  const location = useLocation()
  return (
    <RowLink
      plain
      state={openedFrom(location)}
      value={count || null}
      aria-current={current ? 'page' : undefined}
      // Beside an open list its row is filled from edge to edge of the block.
      className="aria-[current=page]:-mx-7 aria-[current=page]:w-auto aria-[current=page]:bg-tone-container aria-[current=page]:px-7 aria-[current=page]:text-on-tone-container"
      {...row}
    />
  )
}
