import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { useGetExpenseOverview } from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { BarTabs } from '@/layout/BarTabs'
import { openerOf } from '@/layout/goBack'
import { BY_HAND, OVERVIEW } from './addresses'
import { ManualForm } from './ManualForm'
import { ReceiptWays } from './ReceiptWays'
import { InnerPage } from './SectionPage'

/** What no statement has: a receipt with its products, or an expense by hand. */
export function AddPage() {
  const { t } = useTranslation('expenses')
  const overview = useGetExpenseOverview({})
  const location = useLocation()
  const { state }: { state: unknown } = location
  const [params, setParams] = useSearchParams()
  const tab = params.has(BY_HAND) ? 'manual' : 'receipt'
  // Back leads to where the page was opened from, whatever was looked at here.
  const show = (next: Record<string, string>) =>
    setParams(next, { replace: true, preventScrollReset: true, state })
  return (
    <InnerPage
      title={t('add.title')}
      // Storage opens this page too, and gets the member back.
      back={openerOf(location, OVERVIEW)}
      tabs={
        <BarTabs
          label={t('add.tabs')}
          current={tab}
          tabs={[
            {
              id: 'receipt',
              label: t('add.receipt'),
              onSelect: () => show({}),
            },
            {
              id: 'manual',
              label: t('add.manual'),
              onSelect: () => show({ [BY_HAND]: '' }),
            },
          ]}
        />
      }
    >
      {overview.data ? (
        <>
          {/* Both stay: what is typed by hand survives a look at the other tab. */}
          <div hidden={tab !== 'receipt'}>
            <ReceiptWays today={overview.data.today} />
          </div>
          <div hidden={tab !== 'manual'}>
            <ManualForm
              today={overview.data.today}
              currency={overview.data.currency}
            />
          </div>
        </>
      ) : overview.isError ? (
        <LoadFailed
          error={overview.error}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
    </InnerPage>
  )
}
