import { useTranslation } from 'react-i18next'
import type { PlanDayResponse } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { planner } from '@/sections'

/** The plan on Today: how much is done and what comes next. */
export function HomePlan({ plan }: { plan: PlanDayResponse }) {
  const { t } = useTranslation('today')
  const { questions, timed, untimed, total, done, now } = plan
  const next = timed.find(
    ({ status, start }) =>
      status === 'planned' && start !== null && start >= (now ?? ''),
  )
  const loose = untimed.filter(({ status }) => status === 'planned').length
  const detail =
    questions.length > 0
      ? t('planner.question', { count: questions.length })
      : next?.start
        ? t('planner.next', { time: next.start, title: next.title })
        : loose > 0
          ? t('planner.untimed', { count: loose })
          : t(total > 0 ? 'planner.done' : 'planner.empty')
  return (
    <Block rows>
      <RowLink
        section="planner"
        icon={planner.icon}
        to={planner.path}
        title={t('planner.title')}
        detail={detail}
        value={total > 0 ? t('planner.progress', { done, total }) : undefined}
      />
    </Block>
  )
}
