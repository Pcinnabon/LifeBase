import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { Package } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  getListExpenseProductsQueryOptions,
  type ExpenseProductResponse,
} from '@/api/generated'
import { RowLink } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { ADD, productAddress } from './addresses'
import { useCategories } from './categories'
import { moneyText } from './money'
import { PeriodList } from './PeriodList'
import { SectionPage } from './SectionPage'
import { usePeriodSearch } from './usePeriodSearch'

const PAGE = 50

/** What the receipts were made of: how much every product costs the member. */
export function ProductsPage() {
  const { t } = useTranslation('expenses')
  const asked = usePeriodSearch()
  const { period, words, pages } = asked
  const state = openedFrom(useLocation())
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseProductsQueryOptions(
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
    <SectionPage tab="products">
      <PeriodList
        of="products"
        asked={asked}
        failed={lists.find(({ isError }) => isError)}
        pending={lists[0].isPending}
        total={lists[0].data?.total ?? 0}
        rows={lists.flatMap(({ data }) =>
          (data?.items ?? []).map((product) => (
            <ProductRow key={product.id} product={product} />
          )),
        )}
        action={
          <Button asChild>
            <Link to={ADD} state={state}>
              {t('add.open')}
            </Link>
          </Button>
        }
      />
    </SectionPage>
  )
}

function ProductRow({ product }: { product: ExpenseProductResponse }) {
  const { t, i18n } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  const category = useCategories().of(
    product.category_id ?? product.purchase_category_id,
  )
  return (
    <RowLink
      to={productAddress(product.id)}
      state={state}
      icon={(product.name && category?.icon) || Package}
      title={product.name ?? t('products.unnamed')}
      detail={[
        category?.name,
        t('products.purchases', { count: product.purchases }),
      ]
        .filter(Boolean)
        .join(' · ')}
      value={
        <b className="text-base font-semibold text-foreground">
          {moneyText(product.spent_minor, product.currency, i18n.language, {
            whole: true,
          })}
        </b>
      }
      end={null}
    />
  )
}
