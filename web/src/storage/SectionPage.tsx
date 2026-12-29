import { Settings2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { useGetStorageOverview } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { BarParts } from '@/layout/BarParts'
import { BarTabs } from '@/layout/BarTabs'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import {
  OVERVIEW,
  MENU,
  ORDERS,
  RECIPES,
  SETTINGS,
  SHOPPING,
  STOCK,
} from './addresses'

/** What is at home, and what is cooked from it: two parts of one section. */
const PARTS = {
  storage: [
    ['overview', OVERVIEW],
    ['stock', STOCK],
    ['shopping', SHOPPING],
    ['orders', ORDERS],
  ],
  kitchen: [
    ['menu', MENU],
    ['recipes', RECIPES],
  ],
} as const
type Part = keyof typeof PARTS
type Tab = (typeof PARTS)[Part][number][0]

/** Two columns on a computer. */
const WIDE = 'max-w-260 md:px-8'

/** One of the main pages of the section, with their tabs in the bar. */
export function SectionPage({
  tab,
  wide = false,
  children,
}: {
  tab: Tab
  wide?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const location = useLocation()
  const part: Part = tab === 'menu' || tab === 'recipes' ? 'kitchen' : 'storage'
  const overview = useGetStorageOverview().data
  const counts: Partial<Record<Tab, number>> = {
    shopping: overview?.to_buy,
    // What waits for somebody to do something.
    orders: overview && overview.to_order + overview.to_pick_up,
  }
  return (
    <Page
      title={t('sections.storage.title')}
      section="storage"
      close={useCloseTarget()}
      offline={s('offline')}
      className={wide ? WIDE : undefined}
      parts={
        <BarParts
          label={s('parts.label')}
          current={part}
          parts={[
            { id: 'storage', label: s('parts.storage'), to: OVERVIEW },
            { id: 'kitchen', label: s('parts.kitchen'), to: MENU },
          ]}
        />
      }
      tools={
        <Button asChild variant="ghost" size="icon">
          <Link
            to={SETTINGS}
            state={openedFrom(location)}
            aria-label={s('settings.title')}
          >
            <Settings2 />
          </Link>
        </Button>
      }
      tabs={
        <BarTabs
          label={s('tabs.label')}
          current={tab}
          tabs={PARTS[part].map(([id, to]) => ({
            id,
            to,
            label: s(`tabs.${id}`),
            count: counts[id] || undefined,
          }))}
        />
      }
    >
      {children}
    </Page>
  )
}

/** A page one level down. Its arrow leads to the page it was opened from: settings open
 * from every tab, receipts from the overview and from settings. */
export function InnerPage({
  title,
  back,
  offline,
  children,
}: {
  title: string
  /** Where it belongs, when it was opened by its address. */
  back: string
  /** What to say without a network, when it is not about a saved copy. */
  offline?: string
  children: ReactNode
}) {
  const { t: s } = useTranslation('storage')
  return (
    <Page
      title={title}
      section="storage"
      back={openerOf(useLocation(), back)}
      offline={offline ?? s('offline')}
    >
      {children}
    </Page>
  )
}
