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
import { addAddress, CALENDAR, PLANNER, SETTINGS, SOMEDAY } from './addresses'

const TABS = [
  ['day', PLANNER],
  ['calendar', CALENDAR],
  ['someday', SOMEDAY],
] as const

/** Two columns on a computer. */
export const WIDE = 'max-w-260 md:px-8'

/** One of the three main pages of the section, with their tabs in the bar. */
export function SectionPage({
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
  const computer = useMediaQuery('(width >= 47.5rem)')
  const add = { to: addAddress(day), state: openedFrom(location) }
  return (
    <Page
      title={t('sections.planner.title')}
      section="planner"
      close={useCloseTarget()}
      offline={s('offline')}
      className={cn('pb-24', wide && WIDE)}
      tools={
        <>
          {computer && online ? (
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
      {!computer && online ? (
        <FloatingAction icon={Plus} label={s('add.button')} {...add} />
      ) : null}
    </Page>
  )
}

/** A page one level down, opened from one of the main ones. */
export function InnerPage({
  title,
  back = PLANNER,
  children,
}: {
  title: string
  back?: string
  children: ReactNode
}) {
  const { t: s } = useTranslation('planner')
  return (
    <Page
      title={title}
      section="planner"
      back={back}
      close={useCloseTarget()}
      offline={s('offline')}
    >
      {children}
    </Page>
  )
}
