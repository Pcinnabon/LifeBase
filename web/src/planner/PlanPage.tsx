import { Plus, Settings2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { BarAction, FloatingAction } from '@/layout/BarAction'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { addAddress, CALENDAR, SETTINGS, SOMEDAY, PLAN } from './addresses'
import './planner.css'

const TABS = [
  ['day', PLAN],
  ['calendar', CALENDAR],
  ['someday', SOMEDAY],
] as const

/** Two columns on a computer. */
export const WIDE = 'max-w-260 md:px-8'

/** One of the three main pages of the plan, with their tabs in the bar. The plan is a
 * part of LifeBase itself, not a section: it takes the colour of the brand. */
export function PlanPage({
  tab,
  day,
  wide = false,
  children,
}: {
  tab: (typeof TABS)[number][0]
  /** The day something new is for. */
  day?: string
  wide?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('planner')
  const location = useLocation()
  const online = useOnline()
  const wideBar = useMediaQuery('(width >= 60rem)')
  const add = { to: addAddress(day), state: openedFrom(location) }
  return (
    <Page
      title={t('nav.plan')}
      section="brand"
      close={useCloseTarget()}
      offline={s('offline')}
      className={cn('pb-24', wide && WIDE)}
      tools={
        <>
          {wideBar && online ? (
            <BarAction main icon={Plus} label={s('add.button')} {...add} />
          ) : null}
          <Button asChild variant="ghost" size="icon">
            <Link
              to={SETTINGS}
              state={openedFrom(location)}
              aria-label={s('settings.title')}
            >
              <Settings2 />
            </Link>
          </Button>
        </>
      }
      tabs={
        <BarTabs
          label={s('tabs.label')}
          current={tab}
          tabs={TABS.map(([id, to]) => ({ id, to, label: s(`tabs.${id}`) }))}
        />
      }
    >
      {children}
      {!wideBar && online ? (
        <FloatingAction icon={Plus} label={s('add.button')} {...add} />
      ) : null}
    </Page>
  )
}

/** A page one level down, opened from one of the main ones. */
export function InnerPage({
  title,
  back = PLAN,
  children,
}: {
  title: string
  back?: string
  children: ReactNode
}) {
  const { t: s } = useTranslation('planner')
  return (
    <Page title={title} section="brand" back={back} offline={s('offline')}>
      {children}
    </Page>
  )
}
