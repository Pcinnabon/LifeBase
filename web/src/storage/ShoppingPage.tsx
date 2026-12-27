import type { TFunction } from 'i18next'
import { X } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useAddToShoppingList,
  useFinishShopping,
  useGetShoppingList,
  useMarkShoppingRow,
  type ShoppingLineResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { DoneArt } from '@/illustrations/DoneArt'
import { cn } from '@/lib/utils'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { MENU } from './addresses'
import { amountText, packOf } from './amounts'
import { useCategories } from './categories'
import { NAME_MAX } from './limits'
import { SectionPage } from './SectionPage'
import { ReceiptLink } from './WithOverview'
import { useRefreshStorage } from './useRefreshStorage'

/** What to buy and why. It is counted by the backend, so ticking and removing only marks
 * a row. */
export function ShoppingPage() {
  const { t } = useTranslation('storage')
  const list = useGetShoppingList()
  const { data } = list
  const state = openedFrom(useLocation())
  const isEmpty = data?.items.length === 0
  return (
    <SectionPage tab="shopping">
      {data ? (
        <>
          <Add plain={isEmpty} />
          <List items={data.items} today={data.today} />
        </>
      ) : list.isError ? (
        <LoadFailed error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <PageLoading shape="rows" />
      )}
      {isEmpty ? (
        <Summary
          art={<DoneArt />}
          title={t('shopping.empty')}
          text={t('shopping.emptyText')}
        >
          <Button asChild variant="secondary">
            <Link to={MENU} state={state}>
              {t('shopping.openMenu')}
            </Link>
          </Button>
        </Summary>
      ) : null}
    </SectionPage>
  )
}

function Add({
  plain = false,
}: {
  /** On the colour of an empty page, not on a white block. */
  plain?: boolean
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const [text, setText] = useState('')
  const add = useAddToShoppingList({
    mutation: {
      onSuccess: () => {
        setText('')
        return refresh()
      },
    },
  })
  return (
    <Block className={plain ? 'bg-transparent pb-0' : undefined}>
      <form
        noValidate
        className="flex items-end gap-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (text.trim() && !add.isPending)
            add.mutate({ data: { text: text.trim() } })
        }}
      >
        <Field
          className="flex-1"
          label={s('shopping.addLabel')}
          value={text}
          maxLength={NAME_MAX}
          autoComplete="off"
          enterKeyHint="done"
          onChange={({ target }) => setText(target.value)}
        />
        <Button
          type="submit"
          aria-label={s('shopping.add')}
          disabled={!online || !text.trim()}
          pending={add.isPending}
        >
          {s('shopping.addShort')}
        </Button>
      </form>
      {add.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, add.error)}
        </p>
      ) : null}
    </Block>
  )
}

/** A list this long needs no parts. */
const SHORT = 6

const keyOf = (line: ShoppingLineResponse) => line.item_id ?? line.row_id ?? ''

function List({
  items,
  today,
}: {
  items: ShoppingLineResponse[]
  today: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const { categories, of } = useCategories()
  const finish = useFinishShopping({
    mutation: {
      onSuccess: ({ added }) => {
        showToast({
          text: s('shopping.finished', { count: added }),
          section: 'storage',
        })
        return refresh()
      },
    },
  })
  const open = items.filter(({ checked }) => !checked)
  // A long list goes the way a shop does: shelf by shelf.
  const shelves = (
    open.length > SHORT
      ? [
          ...categories.map(({ id, name }) => ({
            name,
            lines: open.filter((line) => line.category_id === id),
          })),
          {
            name: s('shopping.other'),
            lines: open.filter(({ category_id: id }) => !of(id)),
          },
        ]
      : [{ name: s('shopping.other'), lines: open }]
  ).filter(({ lines }) => lines.length > 0)
  const cart = items.filter(({ checked }) => checked)
  return (
    <>
      {shelves.map(({ name, lines }) => (
        <Block key={name} rows title={shelves.length > 1 ? name : undefined}>
          {lines.map((line) => (
            <Line key={keyOf(line)} line={line} today={today} />
          ))}
        </Block>
      ))}
      {cart.length > 0 ? (
        <Block
          rows
          title={s('shopping.cart')}
          actions={
            <>
              {finish.error ? (
                <p role="alert" className="w-full text-sm text-destructive">
                  {errorMessage(t, finish.error)}
                </p>
              ) : null}
              {/* A receipt fills the storage and closes the list by itself. */}
              {online ? <ReceiptLink /> : null}
              <Button
                variant="secondary"
                disabled={!online}
                pending={finish.isPending}
                onClick={() => finish.mutate()}
              >
                {s('shopping.finish')}
              </Button>
            </>
          }
        >
          {cart.map((line) => (
            <Line key={keyOf(line)} line={line} today={today} />
          ))}
        </Block>
      ) : null}
    </>
  )
}

/** Why an item that runs out is here: "4 of 12 pcs left". */
function lowText(
  { unit, left, enough, guessed, pack }: ShoppingLineResponse,
  t: TFunction<'storage'>,
  language: string,
): string {
  if (!unit || left === null) return t('shopping.reason.low')
  if (left === 0) return t(guessed ? 'sheet.lastsOut' : 'shopping.reason.gone')
  // An open carton is a part of one.
  const size = packOf({ unit, pack }, enough)
  const part = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  const some = enough
    ? size
      ? t('shopping.of', {
          left: part.format(left / size),
          enough: t('unit.pcs', { count: enough / size }),
        })
      : t('shopping.of', {
          left: amountText(left, unit, t, language),
          enough: amountText(enough, unit, t, language),
        })
    : amountText(left, unit, t, language)
  return t(guessed ? 'shopping.reason.leftGuess' : 'shopping.reason.left', {
    amount: some,
  })
}

function Line({ line, today }: { line: ShoppingLineResponse; today: string }) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const id = useId()
  const mark = useMarkShoppingRow({ mutation: { onSuccess: refresh } })
  const row = line.item_id ? { item_id: line.item_id } : { row_id: line.row_id }
  // The tick shows at once; the list moves when the answer comes.
  const checked =
    mark.isPending && mark.variables.data.state !== 'removed'
      ? mark.variables.data.state === 'checked'
      : line.checked
  const reason =
    line.reason === 'meal' && line.meal && line.need_by
      ? t('shopping.reason.meal', {
          meal: line.meal,
          day: pastDayText(line.need_by, today, i18n.language),
        })
      : line.reason === 'low'
        ? lowText(line, t, i18n.language)
        : t('shopping.reason.manual')
  const size =
    line.unit && line.amount
      ? packOf({ unit: line.unit, pack: line.pack }, line.amount)
      : null
  const packs = size && line.amount ? line.amount / size : 1
  return (
    <div className="flex min-h-15 items-center gap-4 py-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={!online || mark.isPending}
        aria-label={t('shopping.inCart', { name: line.name })}
        onCheckedChange={(value) =>
          mark.mutate({
            data: { ...row, state: value === true ? 'checked' : 'open' },
          })
        }
      />
      <label htmlFor={id} className="min-w-0 flex-1 text-base/5.5 break-words">
        <span
          className={cn(
            'font-medium',
            checked && 'text-muted-foreground line-through',
          )}
        >
          {line.name}
        </span>
        <small className="mt-0.75 block text-sm/5 text-muted-foreground">
          {reason}
        </small>
      </label>
      {line.amount && line.unit ? (
        <span className="shrink-0 text-right">
          <b className="font-semibold tabular-nums">
            {packs > 1
              ? t('unit.pcs', { count: packs })
              : amountText(line.amount, line.unit, t, i18n.language)}
          </b>
          {packs > 1 && size ? (
            <small className="mt-0.75 block text-sm/5 text-muted-foreground">
              {t('shopping.each', {
                size: amountText(size, line.unit, t, i18n.language),
              })}
            </small>
          ) : null}
        </span>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        className="-mr-2 shrink-0"
        disabled={!online || mark.isPending}
        aria-label={t('shopping.remove', { name: line.name })}
        onClick={() => mark.mutate({ data: { ...row, state: 'removed' } })}
      >
        <X />
      </Button>
    </div>
  )
}
