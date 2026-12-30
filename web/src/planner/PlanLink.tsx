import { CalendarCheck2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { PLAN } from './addresses'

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
