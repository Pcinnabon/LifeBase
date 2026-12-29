import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import {
  useGetExpenseOverview,
  useGetExpenseProduct,
  useListExpenseProducts,
  useMergeExpenseProducts,
  useUpdateExpenseProduct,
  type ExpenseProductDetails,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { ChoiceRow } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { Facts } from './Facts'
import { PRODUCTS } from './addresses'
import { CategoryChips } from './CategoryChips'
import { recentDayText } from './days'
import { moneyText, pricesText, quantityText } from './money'
import { PickTitle } from './PickTitle'
import { InnerPage } from './SectionPage'
import { useRefreshExpenses } from './useRefreshExpenses'

const NAME_MAX = 200

/** One product: what it costs the member and how its price changes. */
export function ProductPage() {
  const { t } = useTranslation('expenses')
  const { productId = '' } = useParams()
  const product = useGetExpenseProduct(productId)
  const overview = useGetExpenseOverview({})
  const failed = product.error ?? overview.error
  return (
    <InnerPage
      title={product.data?.name ?? t('products.one')}
      back={PRODUCTS}
      wide
    >
      {product.data && overview.data ? (
        <Product
          key={product.data.id}
          product={product.data}
          today={overview.data.today}
        />
      ) : failed ? (
        <LoadFailed
          error={failed}
          onRetry={() => {
            void product.refetch()
            void overview.refetch()
          }}
        />
      ) : (
        <PageLoading shape="chart" />
      )}
    </InnerPage>
  )
}

/** Purchases before "Show more". */
const FIRST = 10

function Product({
  product,
  product: { history, currency },
  today,
}: {
  product: ExpenseProductDetails
  today: string
}) {
  const { t, i18n } = useTranslation('expenses')
  const { language } = i18n
  const money = (minor: number) => moneyText(minor, currency, language)
  const prices = history.map(({ total_minor, quantity }) =>
    Math.round(total_minor / quantity),
  )
  const [lowest, highest] = [Math.min(...prices), Math.max(...prices)]
  const [shown, setShown] = useState(FIRST)
  return (
    <>
      <Block>
        <Lead
          title={money(product.spent_minor)}
          caption={t('products.since', {
            day: pastDayText(product.first_date, today, language),
          })}
        >
          {[
            t('products.purchases', { count: product.purchases }),
            t('products.bought', {
              quantity: quantityText(product.quantity, language),
            }),
          ].join(' · ')}
        </Lead>
        {prices.length > 0 ? (
          <Facts
            facts={[
              [t('products.lastPrice'), money(prices[0])],
              [
                t('products.range'),
                lowest === highest
                  ? ''
                  : pricesText(lowest, highest, currency, language),
              ],
            ]}
          />
        ) : null}
      </Block>
      <div className="split">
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
          {history.slice(0, shown).map((one, index) => (
            <Row
              key={index}
              title={recentDayText(one.date, today, language)}
              detail={[
                one.seller,
                one.quantity === 1
                  ? null
                  : t('products.amount', {
                      quantity: quantityText(one.quantity, language),
                      price: money(prices[index]),
                    }),
              ]
                .filter(Boolean)
                .join(' · ')}
              value={
                <b className="text-base font-semibold text-foreground">
                  {money(one.total_minor)}
                </b>
              }
            />
          ))}
        </Block>
        <Edit product={product} />
      </div>
    </>
  )
}

function Edit({ product }: { product: ExpenseProductDetails }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [name, setName] = useState(product.name ?? '')
  const [category, setCategory] = useState(product.category_id)
  const [merging, setMerging] = useState(false)
  const save = useUpdateExpenseProduct({
    mutation: {
      onSuccess: () => {
        showToast({ text: s('sheet.saved'), section: 'expenses' })
        return refresh()
      },
    },
  })
  const changed =
    name.trim() !== (product.name ?? '') || category !== product.category_id
  return (
    <Block title={s('products.edit')}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim() || !changed || save.isPending) return
          save.mutate({
            productId: product.id,
            data: { name: name.trim(), category_id: category },
          })
        }}
      >
        <Field
          label={s('products.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          onChange={({ target }) => setName(target.value)}
        />
        <PickTitle>{s('fields.category')}</PickTitle>
        <CategoryChips
          value={category}
          onChange={setCategory}
          none={s('products.sameCategory')}
        />
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <div className="grid gap-3 md:flex">
          <Button
            type="submit"
            disabled={!online || !changed || !name.trim()}
            pending={save.isPending}
          >
            {t('common.save')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-haspopup="dialog"
            disabled={!online}
            onClick={() => setMerging(true)}
          >
            {s('products.merge')}
          </Button>
        </div>
      </form>
      {merging ? (
        <MergeSheet product={product} onClose={() => setMerging(false)} />
      ) : null}
    </Block>
  )
}

/** The same product under another name, of another shop: its purchases move here. */
function MergeSheet({
  product,
  onClose,
}: {
  product: ExpenseProductDetails
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const [search, setSearch] = useState('')
  const [other, setOther] = useState<string | null>(null)
  const words = search.trim()
  const list = useListExpenseProducts({
    period: 'all',
    limit: 20,
    offset: 0,
    ...(words ? { q: words } : {}),
  })
  const merge = useMergeExpenseProducts({
    mutation: {
      onSuccess: () => {
        onClose()
        showToast({ text: s('products.merged'), section: 'expenses' })
        return refresh()
      },
    },
  })
  const items = (list.data?.items ?? []).filter(({ id }) => id !== product.id)
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle>{s('products.mergeTitle')}</DialogTitle>
        <p className="text-muted-foreground">{s('products.mergeText')}</p>
        <SearchField
          label={s('products.search')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setOther(null)
          }}
        />
        <div className="grid">
          {items.map((item) => (
            <ChoiceRow
              key={item.id}
              selected={item.id === other}
              onSelect={() => setOther(item.id)}
              detail={[
                item.last_seller,
                moneyText(item.last_price_minor, item.currency, i18n.language),
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              {item.name ?? s('products.unnamed')}
            </ChoiceRow>
          ))}
          {list.data && items.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">
              {s('list.notFound')}
            </p>
          ) : null}
        </div>
        {merge.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, merge.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            disabled={!other}
            pending={merge.isPending}
            onClick={() => {
              if (other) {
                merge.mutate({
                  productId: product.id,
                  data: { other_id: other },
                })
              }
            }}
          >
            {s('products.mergeDo')}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost" disabled={merge.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
