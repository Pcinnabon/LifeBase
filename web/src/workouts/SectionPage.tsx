import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { CALENDAR, PROGRAMS, STATS, TODAY } from './addresses'

const TABS = [
  ['today', TODAY],
  ['programs', PROGRAMS],
  ['calendar', CALENDAR],
  ['stats', STATS],
] as const

/** One of the four main pages of the section, with their tabs in the bar. */
export function SectionPage({
  tab,
  tools,
  offline,
  wide = false,
  children,
}: {
  tab: (typeof TABS)[number][0]
  tools?: ReactNode
  /** What still works here without a network. */
  offline?: string
  /** Two columns on a computer. */
  wide?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  return (
    <Page
      title={t('sections.workouts.title')}
      section="workouts"
      close={useCloseTarget()}
      tools={tools}
      offline={offline}
      className={wide ? 'max-w-260 md:px-8' : undefined}
      tabs={
        <BarTabs
          label={s('tabs.label')}
          current={tab}
          tabs={TABS.map(([id, to]) => ({ id, to, label: s(`tabs.${id}`) }))}
        />
      }
    >
      {children}
    </Page>
  )
}
