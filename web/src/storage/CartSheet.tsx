import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleSlash, PackagePlus } from 'lucide-react'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  finishShopping,
  type CartLine,
  type ShoppingLineResponse,
} from '@/api/generated'
import { RowButton } from '@/components/Block'
import { GuardedSheet } from '@/components/GuardedSheet'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { AmountRow } from './AmountRow'
import { amountText, packOf } from './amounts'
import {
  isStored,
  planned,
  stepOf,
  toCartLine,
  type Bought,
  type NewThing,
} from './bought'
import { BoughtSheet } from './BoughtSheet'
import { rowKey, sendTicks, tick } from './ticks'
import { useRefreshStorage } from './useRefreshStorage'
import { WordsSheet } from './WordsSheet'

/** What was bought, before anything of it is stored: the list only knows what was planned.
 * A receipt says it by itself, so this is for a purchase without one. */
export function CartSheet({
  lines,
  today,
  onClose,
  onFinished,
}: {
  /** Everything in the cart. */
  lines: ShoppingLineResponse[]
  today: string
  onClose: () => void
  onFinished?: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('storage')
  const online = useOnline()
  const queryClient = useQueryClient()
  const refresh = useRefreshStorage()
  const [said, setSaid] = useState<Record<string, Bought>>({})
  const [things, setThings] = useState<Record<string, NewThing | undefined>>({})
  const [open, setOpen] = useState<string | null>(null)
  const boughtOf = (line: ShoppingLineResponse) =>
    said[rowKey(line)] ?? planned(line)
  const say = (line: ShoppingLineResponse, bought: Bought) =>
    setSaid((now) => ({ ...now, [rowKey(line)]: bought }))
  const ready = lines
    .map((line) => toCartLine(line, boughtOf(line), things[rowKey(line)]))
    .filter((line) => line !== null)
  const stored = ready.filter(isStored).length
  const unknown = lines.length - ready.length
  const finish = useMutation({
    mutationFn: async (data: CartLine[]) => {
      // The server puts away what it knows to be ticked.
      await sendTicks(queryClient)
      return finishShopping({ lines: data })
    },
    onSuccess: ({ added }) => {
      showToast({
        text: added
          ? s('shopping.finished', { count: added })
          : s('cart.crossedOut'),
        section: 'storage',
      })
      // An open window keeps the member on the page, so it goes first.
      flushSync(onClose)
      onFinished?.()
      return refresh()
    },
  })
  const putAway = () => {
    if (online && ready.length > 0 && !finish.isPending) finish.mutate(ready)
  }
  const chosen = lines.find((line) => rowKey(line) === open)
  const back = () => setOpen(null)
  if (chosen?.item_id) {
    return (
      <BoughtSheet
        name={chosen.name}
        unit={chosen.unit}
        bought={boughtOf(chosen)}
        onSave={(bought) => {
          say(chosen, bought)
          back()
        }}
        onClose={back}
      />
    )
  }
  if (chosen) {
    return (
      <WordsSheet
        line={chosen}
        thing={things[rowKey(chosen)]}
        onSave={(thing) => {
          setThings((now) => ({ ...now, [rowKey(chosen)]: thing }))
          back()
        }}
        onClose={back}
      />
    )
  }
  const items = lines.filter(({ item_id: id }) => id)
  const words = lines.filter(({ item_id: id }) => !id)
  return (
    <GuardedSheet
      changed={
        Object.keys(said).length > 0 || Object.values(things).some(Boolean)
      }
      text={s('cart.unsaved')}
      canSave={online && ready.length > 0}
      saving={finish.isPending}
      onSave={putAway}
      onClose={onClose}
    >
      <DialogTitle>{s('cart.title')}</DialogTitle>
      {items.some(({ unit }) => unit) ? (
        <p className="text-sm/5 text-muted-foreground">{s('cart.text')}</p>
      ) : null}
      {items.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
          {items.map((line) => (
            <Item
              key={rowKey(line)}
              line={line}
              bought={boughtOf(line)}
              today={today}
              onOpen={() => setOpen(rowKey(line))}
              onChange={(bought) => say(line, bought)}
              onRemove={() => {
                tick(queryClient, line, false)
                if (lines.length === 1) onClose()
              }}
            />
          ))}
        </div>
      ) : null}
      {words.length > 0 ? (
        <section className="grid grid-cols-[minmax(0,1fr)]">
          <h3 className="text-base/5 font-bold">{s('cart.words')}</h3>
          <div className="grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
            {words.map((line) => {
              const thing = things[rowKey(line)]
              return (
                <RowButton
                  key={rowKey(line)}
                  icon={thing ? PackagePlus : CircleSlash}
                  title={line.name}
                  detail={
                    thing
                      ? s('cart.new', {
                          amount:
                            thing.unit && thing.amount
                              ? amountText(
                                  thing.amount,
                                  thing.unit,
                                  s,
                                  i18n.language,
                                )
                              : s('level.enough'),
                        })
                      : s('cart.crossing')
                  }
                  aria-haspopup="dialog"
                  onClick={() => setOpen(rowKey(line))}
                />
              )
            })}
          </div>
        </section>
      ) : null}
      {unknown > 0 ? (
        <p role="status" className="text-sm/5 text-muted-foreground">
          {s('cart.unknownLeft', { count: unknown })}
        </p>
      ) : null}
      {finish.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, finish.error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          disabled={!online || ready.length === 0}
          pending={finish.isPending}
          onClick={putAway}
        >
          {stored > 0 || ready.length === 0
            ? s('cart.put', { count: stored })
            : s('cart.crossOutAll')}
        </Button>
        <DialogClose asChild>
          <Button variant="ghost" disabled={finish.isPending}>
            {t('common.cancel')}
          </Button>
        </DialogClose>
      </DialogFooter>
    </GuardedSheet>
  )
}

function Item({
  line,
  bought,
  today,
  onOpen,
  onChange,
  onRemove,
}: {
  line: ShoppingLineResponse
  bought: Bought
  today: string
  onOpen: () => void
  onChange: (bought: Bought) => void
  onRemove: () => void
}) {
  const { t, i18n } = useTranslation('storage')
  const { language } = i18n
  const { name, unit } = line
  const { amount, pack, expiresOn } = bought
  const isUnknown = unit !== null && !amount
  const size = unit && packOf({ unit, pack }, amount)
  const step = unit ? stepOf(unit, bought) : 0
  const details = [
    isUnknown ? t('cart.noAmount') : null,
    unit && amount && size && amount > size
      ? t('pack.left', {
          count: amount / size,
          size: amountText(size, unit, t, language),
        })
      : null,
    expiresOn
      ? t('sheet.until', { day: pastDayText(expiresOn, today, language) })
      : null,
  ].filter(Boolean)
  return (
    <AmountRow
      name={name}
      detail={details.join(' · ')}
      value={
        isUnknown ? (
          <span className="font-semibold text-on-tone-container">
            {t('cart.howMuch')}
          </span>
        ) : (
          <b className="text-base font-semibold text-foreground">
            {unit && amount
              ? amountText(amount, unit, t, language)
              : t('level.enough')}
          </b>
        )
      }
      removeLabel={t('cart.notBought', { name })}
      onOpen={onOpen}
      onLess={
        amount && amount > step
          ? () => onChange({ ...bought, amount: amount - step })
          : undefined
      }
      onMore={
        amount
          ? () => onChange({ ...bought, amount: amount + step })
          : undefined
      }
      onRemove={onRemove}
    />
  )
}
