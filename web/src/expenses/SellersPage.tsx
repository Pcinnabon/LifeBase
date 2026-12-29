import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  getListExpenseSellersQueryOptions,
  type ExpenseSellerResponse,
} from '@/api/generated'
import { RowLink } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { sellerAddress, UPLOAD } from './addresses'
import { useCategories } from './categories'
import { moneyText } from './money'
import { PeriodList } from './PeriodList'
import { SectionPage } from './SectionPage'
import { usePeriodSearch } from './usePeriodSearch'

const PAGE = 50

/** Where the money goes: how much is spent at every seller. */
export function SellersPage() {
  const { t } = useTranslation('expenses')
  const asked = usePeriodSearch()
  const { period, words, pages } = asked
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
  return (
    <SectionPage tab="sellers">
      <PeriodList
        of="sellers"
        asked={asked}
        failed={lists.find(({ isError }) => isError)}
        pending={lists[0].isPending}
        total={lists[0].data?.total ?? 0}
        rows={lists.flatMap(({ data }) =>
          (data?.items ?? []).map((seller) => (
            <SellerRow key={seller.id} seller={seller} />
          )),
        )}
        action={
          <Button asChild>
            <Link to={UPLOAD} state={state}>
              {t('upload.title')}
            </Link>
          </Button>
        }
      />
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
      end={null}
    />
  )
}
