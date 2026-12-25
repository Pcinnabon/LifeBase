import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { Store } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import {
  getListExpenseSellersQueryOptions,
  type ExpenseSellerResponse,
} from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { openedFrom } from '@/layout/goBack'
import { isPeriod, PERIODS, type Period } from '@/workouts/statsFormat'
import { sellerAddress, UPLOAD } from './addresses'
import { useCategories } from './categories'
import { moneyText } from './money'
import { SectionPage } from './SectionPage'

const PAGE = 50

/** Where the money goes: how much is spent at every seller. */
export function SellersPage() {
  const { t } = useTranslation('expenses')
  const [params, setParams] = useSearchParams()
  const asked = params.get('period')
  const period: Period = isPeriod(asked) ? asked : 'month'
  const [search, setSearch] = useState('')
  const words = useDeferredValue(search.trim())
  const [pages, setPages] = useState(1)
  const state = openedFrom(useLocation())
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseSellersQueryOptions(
        {
          period,
          ...(words ? { q: words } : {}),
          limit: PAGE,
          offset: index * PAGE,
        },
        { query: { placeholderData: keepPreviousData } },
      ),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const failed = lists.find(({ isError }) => isError)
  const choosePeriod = (value: Period) => {
    setPages(1)
    setParams(value === 'month' ? {} : { period: value }, {
      replace: true,
      preventScrollReset: true,
    })
  }
  return (
    <SectionPage tab="sellers">
      <Block className="gap-3">
        <Choices
          label={t('products.period')}
          options={PERIODS.map((value) => ({
            value,
            label: t(`products.periods.${value}`),
          }))}
          value={period}
          onChange={choosePeriod}
        />
        <SearchField
          label={t('sellers.search')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPages(1)
          }}
        />
      </Block>
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : first.isPending ? (
        <PageLoading shape="rows" />
      ) : items.length > 0 ? (
        <Block rows>
          {items.map((seller) => (
            <SellerRow key={seller.id} seller={seller} />
          ))}
        </Block>
      ) : words ? (
        <Block>
          <p className="py-6 text-center text-muted-foreground">
            {t('list.notFound')}
          </p>
        </Block>
      ) : (
        <Summary
          art={<ReceiptArt />}
          title={t('sellers.emptyTitle')}
          text={t('sellers.emptyText')}
        >
          <Button asChild>
            <Link to={UPLOAD} state={state}>
              {t('upload.title')}
            </Link>
          </Button>
          {period === 'all' ? null : (
            <Button variant="secondary" onClick={() => choosePeriod('all')}>
              {t('products.showAll')}
            </Button>
          )}
        </Summary>
      )}
      {(first.data?.total ?? 0) > items.length && items.length > 0 ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setPages(pages + 1)}
        >
          {t('list.more')}
        </Button>
      ) : null}
    </SectionPage>
  )
}

function SellerRow({ seller }: { seller: ExpenseSellerResponse }) {
  const { t, i18n } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  const category = useCategories().of(seller.category_id)
  return (
    <RowLink
      to={sellerAddress(seller.id)}
      state={state}
      icon={category?.icon ?? Store}
      title={seller.name}
      detail={[
        t('products.purchases', { count: seller.purchases }),
        seller.purchases > 1
          ? t('sellers.average', {
              sum: moneyText(
                seller.average_minor,
                seller.currency,
                i18n.language,
                { whole: true },
              ),
            })
          : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      value={
        <b className="text-base font-semibold text-foreground">
          {moneyText(seller.spent_minor, seller.currency, i18n.language, {
            whole: true,
          })}
        </b>
      }
    />
  )
}
