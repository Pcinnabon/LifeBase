import { ChefHat } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useChangeStockItem,
  type StockItemResponse,
  type StorageOverview,
} from '@/api/generated'
import { Block, Row, RowLink } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { AddItems } from './AddItems'
import { MENU, RECEIPTS, SHOPPING } from './addresses'
import { amountText, leftText } from './amounts'
import { ItemRow } from './ItemRow'
import { ItemSheet } from './ItemSheet'
import { MinimumSheet } from './MinimumSheet'
import { SectionPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'
import { WithOverview } from './WithOverview'

/** The first page of the section: what needs a look today. */
export function OverviewPage() {
  return (
    <SectionPage tab="overview" wide>
      <WithOverview>{(data) => <Overview data={data} />}</WithOverview>
    </SectionPage>
  )
}

function Overview({ data }: { data: StorageOverview }) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const state = openedFrom(useLocation())
  const [open, setOpen] = useState<string | null>(null)
  const { today, soon, low, doubtful, offers } = data
  // Two columns on a computer, when there is something for both.
  const isSplit = doubtful.length + offers.length > 0 && low.length > 0
  return (
    <>
      <Block>
        <Lead title={t('home.count', { count: data.at_home })}>
          {low.length > 0
            ? t('home.low', { count: low.length })
            : soon.length > 0
              ? null
              : t('home.calm')}
        </Lead>
        {online ? (
          <div className="grid gap-3 md:flex">
            <AddItems />
          </div>
        ) : null}
      </Block>
      {data.receipt_rows > 0 ? (
        <section className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-tone-container px-4 py-4 text-on-tone-container md:px-7">
          <p className="min-w-48 flex-1 font-semibold">
            {t('receipts.ask', { count: data.receipt_rows })}
            <small className="mt-0.5 block text-sm/5 font-normal">
              {t('receipts.once')}
            </small>
          </p>
          <Button asChild>
            <Link to={RECEIPTS} state={state}>
              {t('receipts.answer')}
            </Link>
          </Button>
        </section>
      ) : null}
      {soon.length > 0 ? (
        <Block rows>
          <RowLink
            to={MENU}
            icon={ChefHat}
            title={t('home.soon', { count: soon.length })}
            detail={soon.map(({ name }) => name).join(', ')}
          />
        </Block>
      ) : null}
      <div className={cn('grid gap-3', isSplit && 'split')}>
        <div className="grid content-start gap-3 empty:hidden">
          {doubtful.length > 0 ? (
            <Block rows title={t('home.doubtTitle')}>
              {doubtful.map((item) => (
                <Doubt key={item.id} item={item} />
              ))}
            </Block>
          ) : null}
          {offers.length > 0 ? (
            <Block rows title={t('home.offerTitle')}>
              {offers.map((item) => (
                <Offer key={item.id} item={item} />
              ))}
            </Block>
          ) : null}
        </div>
        <div className="grid content-start gap-3 empty:hidden">
          {low.length > 0 ? (
            <Block
              rows
              title={t('home.lowTitle')}
              actions={
                <Button asChild variant="secondary">
                  <Link to={SHOPPING}>{t('home.toList')}</Link>
                </Button>
              }
            >
              {low.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  today={today}
                  onOpen={() => setOpen(item.id)}
                />
              ))}
            </Block>
          ) : null}
        </div>
      </div>
      {open ? (
        <ItemSheet id={open} today={today} onClose={() => setOpen(null)} />
      ) : null}
    </>
  )
}

/** By the usual speed it has run out: somebody looks and says. */
function Doubt({ item }: { item: StockItemResponse }) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const change = useChangeStockItem({ mutation: { onSuccess: refresh } })
  const say = (amount: number) =>
    change.mutate({ itemId: item.id, data: { kind: 'set', amount } })
  const disabled = !online || change.isPending
  return (
    <div className="flex items-center gap-2">
      <Row
        title={item.name}
        detail={`${leftText(item, t, i18n.language)}. ${t('home.doubt')}`}
      />
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        aria-label={`${item.name}: ${t('home.yes')}`}
        onClick={() => say(item.amount ?? 0)}
      >
        {t('home.yes')}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        aria-label={`${item.name}: ${t('home.no')}`}
        onClick={() => say(0)}
      >
        {t('home.no')}
      </Button>
    </div>
  )
}

/** By the history of purchases a minimum would help: the member sets their own. */
function Offer({ item }: { item: StockItemResponse }) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const [open, setOpen] = useState(false)
  const { unit, offered_minimum: offer } = item
  if (!unit || !offer) return null
  const amount = amountText(offer, unit, t, i18n.language)
  return (
    <div className="flex items-center gap-2">
      <Row title={item.name} detail={t('home.offer', { amount })} />
      <Button
        variant="secondary"
        size="sm"
        disabled={!online}
        aria-haspopup="dialog"
        aria-label={`${item.name}: ${t('home.offerSet')}`}
        onClick={() => setOpen(true)}
      >
        {t('home.offerSet')}
      </Button>
      {open ? (
        <MinimumSheet
          item={item}
          unit={unit}
          offer={offer}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  )
}
