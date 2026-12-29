import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  getListExpenseStatementsQueryOptions,
  type ExpenseStatementResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { UPLOAD } from './addresses'
import { InnerPage } from './SectionPage'
import { StatementRows } from './StatementRows'

const PAGE = 20

/** Every uploaded statement by the year of its period. */
export function UploadsPage() {
  const { t } = useTranslation('expenses')
  const [pages, setPages] = useState(1)
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseStatementsQueryOptions(
        { limit: PAGE, offset: index * PAGE },
        { query: { placeholderData: keepPreviousData } },
      ),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const total = first.data?.total ?? 0
  const failed = lists.find(({ isError }) => isError)
  return (
    <InnerPage title={t('upload.earlier')} back={UPLOAD}>
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : first.isPending ? (
        <PageLoading shape="rows" />
      ) : items.length === 0 ? (
        <Summary
          art={<ReceiptArt />}
          title={t('upload.emptyTitle')}
          text={t('upload.emptyText')}
        >
          <Button asChild>
            <Link to={UPLOAD}>{t('upload.title')}</Link>
          </Button>
        </Summary>
      ) : (
        <>
          {byYear(items).map(([year, statements]) => (
            <Block key={year} rows title={year}>
              <StatementRows statements={statements} />
            </Block>
          ))}
          {total > items.length ? (
            <Button
              variant="secondary"
              className="mx-4 md:mx-0"
              onClick={() => setPages(pages + 1)}
            >
              {t('list.more')}
            </Button>
          ) : null}
        </>
      )}
    </InnerPage>
  )
}

function byYear(items: ExpenseStatementResponse[]) {
  const years = new Map<string, ExpenseStatementResponse[]>()
  for (const item of items) {
    const year = (item.period_last ?? item.created_at).slice(0, 4)
    years.set(year, [...(years.get(year) ?? []), item])
  }
  return [...years]
}
