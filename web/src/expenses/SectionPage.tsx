import { Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import {
  OVERVIEW,
  PRODUCTS,
  SELLERS,
  SETTINGS,
  TRANSACTIONS,
} from './addresses'

const TABS = [
  ['overview', OVERVIEW],
  ['transactions', TRANSACTIONS],
  ['sellers', SELLERS],
  ['products', PRODUCTS],
] as const

/** Two columns on a computer. */
export const WIDE = 'max-w-260 md:px-8'

/** One of the four main pages of the section, with their tabs in the bar. */
export function SectionPage({
  tab,
  wide = false,
  children,
}: {
  tab: (typeof TABS)[number][0]
  wide?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const location = useLocation()
  return (
    <Page
      title={t('sections.expenses.title')}
      section="expenses"
      close={useCloseTarget()}
      offline={s('offline')}
      className={wide ? WIDE : undefined}
      tools={
        <Button asChild variant="ghost" size="icon">
          <Link
            to={SETTINGS}
            state={openedFrom(location)}
            aria-label={s('settings.title')}
          >
            <Settings />
          </Link>
        </Button>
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
    </Page>
  )
}

/** A page one level down, opened from one of the main ones. */
export function InnerPage({
  title,
  back,
  wide = false,
  offline,
  tabs,
  children,
}: {
  title: string
  back: string
  wide?: boolean
  /** What being offline means here, when it is not a saved copy. */
  offline?: string
  tabs?: ReactNode
  children: ReactNode
}) {
  const { t: s } = useTranslation('expenses')
  return (
    <Page
      title={title}
      section="expenses"
      back={back}
      close={useCloseTarget()}
      offline={offline ?? s('offline')}
      tabs={tabs}
      className={wide ? WIDE : undefined}
    >
      {children}
    </Page>
  )
}
