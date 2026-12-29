import { CalendarCheck2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Block, RowLink } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { PLAN } from './addresses'
import type { useHomePlan } from './useHomePlan'
import './planner.css'

/** The way to the plan of the day in the bar of Today. */
export function PlanLink() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="icon">
      <Link
        to={PLAN}
        state={openedFrom(useLocation())}
        aria-label={t('nav.plan')}
      >
        <CalendarCheck2 />
      </Link>
    </Button>
  )
}

/** The plan on Today in a few lines: what comes next. Everything else is on its page. */
export function HomePlan({
  plan: { next, left, done, total },
}: {
  plan: ReturnType<typeof useHomePlan>
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('planner')
  const more = left - next.length
  return (
    <Block rows>
      <RowLink
        icon={CalendarCheck2}
        to={PLAN}
        state={openedFrom(useLocation())}
        title={t('nav.plan')}
        detail={s('home.progress', { done, total })}
      />
      {next.length > 0 ? (
        <div className="py-3.5">
          <ul className="plan-next">
            {next.map((item) => (
              <li key={item.id} data-source={item.source_section}>
                <time>{item.start ?? ''}</time>
                <span>{item.title}</span>
              </li>
            ))}
          </ul>
          {more > 0 ? (
            <p className="pt-2 pl-13.5 text-sm text-muted-foreground">
              {s('home.more', { count: more })}
            </p>
          ) : null}
        </div>
      ) : null}
    </Block>
  )
}
