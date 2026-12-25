import { Package } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import { useGetExpenseSeller, type ExpenseSellerDetails } from '@/api/generated'
import { Block, Row, RowLink } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { pastDayText } from '@/workouts/format'
import { productAddress, SELLERS } from './addresses'
import { useCategories } from './categories'
import { moneyText, monthText, quantityText } from './money'
import { MoneyBars } from './MoneyBars'
import { InnerPage } from './SectionPage'
import { TransactionRow } from './TransactionRow'
import { TransactionSheet } from './TransactionSheet'

/** Rows shown at once, and by every "Show more". */
const FIRST = 10

/** One seller: how much and how often, by month, and what was bought there. */
export function SellerPage() {
  const { t } = useTranslation('expenses')
  const { sellerId = '' } = useParams()
  const seller = useGetExpenseSeller(sellerId)
  return (
    <InnerPage
      title={seller.data?.name ?? t('sellers.one')}
      back={SELLERS}
      wide
    >
      {seller.data ? (
        <Seller key={seller.data.id} seller={seller.data} />
      ) : seller.isError ? (
        <LoadFailed
          error={seller.error}
          onRetry={() => void seller.refetch()}
        />
      ) : (
        <PageLoading shape="chart" />
      )}
    </InnerPage>
  )
}

function Seller({
  seller,
  seller: { currency, today, months, products, addresses },
}: {
  seller: ExpenseSellerDetails
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const category = useCategories().of(seller.category_id)
  const money = (minor: number) =>
    moneyText(minor, currency, language, { whole: true })
  return (
    <>
      <Block>
        <Lead
          title={money(seller.spent_minor)}
          caption={t('products.since', {
            day: pastDayText(seller.first_date, today, language),
          })}
        >
          {[
            t('products.purchases', { count: seller.purchases }),
            category?.name,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Lead>
        <div className="divide-y divide-(--outline-variant)">
          <Row
            title={t('sellers.averageTitle')}
            value={money(seller.average_minor)}
          />
          <Row
            title={t('sellers.last')}
            value={pastDayText(seller.last_date, today, language)}
          />
          {addresses.length > 0 ? (
            <Row title={t('sellers.address')} detail={addresses.join('; ')} />
          ) : null}
        </div>
      </Block>
      <div className="split">
        <div className="grid content-start gap-3">
          {months.length > 1 ? (
            <Block title={t('overview.months')}>
              <MoneyBars
                label={t('overview.months')}
                most={t('overview.most', {
                  sum: money(
                    Math.max(0, ...months.map((one) => one.spent_minor)),
                  ),
                })}
                bars={months.map(({ month, spent_minor }) => ({
                  id: month,
                  value: spent_minor,
                  title: `${monthText(month, language)}: ${money(spent_minor)}`,
                }))}
                names={[
                  monthText(months[0].month, language),
                  monthText(months[months.length - 1].month, language),
                ]}
              />
            </Block>
          ) : null}
          <Products products={products} currency={currency} />
        </div>
        <History seller={seller} />
      </div>
    </>
  )
}

/** Known only from receipts: a statement has no products. */
function Products({
  products,
  currency,
}: {
  products: ExpenseSellerDetails['products']
  currency: string
}) {
  const { t, i18n } = useTranslation('expenses')
  const [all, setAll] = useState(false)
  const state = openedFrom(useLocation())
  if (products.length === 0) {
    return (
      <Block title={t('sellers.products')}>
        <p className="text-muted-foreground">{t('sellers.noProducts')}</p>
      </Block>
    )
  }
  return (
    <Block
      rows
      title={t('sellers.products')}
      actions={
        products.length > FIRST && !all ? (
          <Button variant="secondary" onClick={() => setAll(true)}>
            {t('list.more')}
          </Button>
        ) : null
      }
    >
      {products.slice(0, all ? undefined : FIRST).map((product) => (
        <RowLink
          key={product.id}
          to={productAddress(product.id)}
          state={state}
          icon={Package}
          title={product.name ?? t('products.unnamed')}
          detail={[
            t('products.purchases', { count: product.purchases }),
            t('products.bought', {
              quantity: quantityText(product.quantity, i18n.language),
            }),
          ].join(' · ')}
          value={
            <b className="text-base font-semibold text-foreground">
              {moneyText(product.spent_minor, currency, i18n.language, {
                whole: true,
              })}
            </b>
          }
        />
      ))}
    </Block>
  )
}

function History({
  seller: { history, today },
}: {
  seller: ExpenseSellerDetails
}) {
  const { t, i18n } = useTranslation('expenses')
  const [shown, setShown] = useState(FIRST)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <Block
        rows
        title={t('products.history')}
        actions={
          history.length > shown ? (
            <Button variant="secondary" onClick={() => setShown(shown + 30)}>
              {t('list.more')}
            </Button>
          ) : null
        }
      >
        {history.slice(0, shown).map((transaction) => (
          <TransactionRow
            key={transaction.id}
            transaction={transaction}
            extra={pastDayText(transaction.date, today, i18n.language)}
            onOpen={() => setOpen(transaction.id)}
          />
        ))}
      </Block>
      {open ? (
        <TransactionSheet
          id={open}
          today={today}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  )
}
