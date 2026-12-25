import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetExpenseOverview } from '@/api/generated'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { PERIODS } from '@/workouts/statsFormat'
import type { usePeriodSearch } from './usePeriodSearch'

/** The shops or the products of a period: the search over them, their rows, and what to
 * do when there are none. */
export function PeriodList({
  of,
  asked: { period, search, words, choosePeriod, setSearch, showMore },
  failed,
  pending,
  rows,
  total,
  action,
}: {
  of: 'sellers' | 'products'
  asked: ReturnType<typeof usePeriodSearch>
  failed?: { error: unknown; refetch: () => unknown }
  pending: boolean
  rows: ReactNode[]
  total: number
  /** What brings the first of them. */
  action: ReactNode
}) {
  const { t } = useTranslation('expenses')
  const overview = useGetExpenseOverview({})
  if (failed) {
    return (
      <LoadFailed error={failed.error} onRetry={() => void failed.refetch()} />
    )
  }
  const isEmpty = !pending && rows.length === 0
  const notFound = isEmpty && words !== ''
  // Not one ever, or only not one of this period.
  const none =
    isEmpty && !notFound
      ? period === 'all' || overview.data?.empty
        ? 'ever'
        : period
      : null
  const all = (label: string) => (
    <Button onClick={() => choosePeriod('all')}>{label}</Button>
  )
  return (
    <>
      {none === 'ever' ? null : (
        <Block className={notFound ? 'bg-transparent pb-0' : 'gap-3'}>
          {notFound ? null : (
            <Choices
              label={t('products.period')}
              options={PERIODS.map((value) => ({
                value,
                label: t(`products.periods.${value}`),
              }))}
              value={period}
              onChange={choosePeriod}
            />
          )}
          {/* The key keeps the field, and the cursor in it, when the periods go. */}
          <SearchField
            key="search"
            label={t(`${of}.search`)}
            value={search}
            onChange={setSearch}
          />
        </Block>
      )}
      {pending ? (
        <PageLoading shape="rows" />
      ) : notFound ? (
        <Summary
          art={<ChooseArt />}
          title={t('list.notFound')}
          text={t(`${of}.nothing.${period}`)}
        >
          {period === 'all' ? null : all(t('list.allTime'))}
          <Button
            variant={period === 'all' ? 'default' : 'ghost'}
            onClick={() => setSearch('')}
          >
            {t('list.clearSearch')}
          </Button>
        </Summary>
      ) : none === 'ever' ? (
        <Summary
          art={<ReceiptArt />}
          title={t(`${of}.emptyTitle`)}
          text={t(`${of}.emptyText`)}
        >
          {action}
        </Summary>
      ) : none ? (
        <Summary
          art={<ReceiptArt />}
          title={t(`${of}.none.${none}`)}
          text={t(`${of}.noneText`)}
        >
          {all(t('products.showAll'))}
        </Summary>
      ) : (
        <Block
          rows
          actions={
            total > rows.length ? (
              <Button variant="secondary" onClick={showMore}>
                {t('list.more')}
              </Button>
            ) : null
          }
        >
          {rows}
        </Block>
      )}
    </>
  )
}
