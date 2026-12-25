import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExpenseReceiptRead } from '@/api/generated'
import { Row } from '@/components/Block'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { pastDayText } from '@/workouts/format'
import { boughtText } from './bought'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { moneyText } from './money'
import { PickTitle } from './PickTitle'
import { useMoneyInput } from './useMoneyInput'

const NAME_MAX = 200

/** One receipt an assistant has read: what it could not read or read wrong is corrected
 * here, before anything is stored. */
export function ReadReceiptSheet({
  receipt,
  today,
  onSave,
  onClose,
}: {
  receipt: ExpenseReceiptRead
  today: string
  onSave: (receipt: ExpenseReceiptRead) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const { language } = i18n
  const { of } = useCategories()
  const { currency, items, known } = receipt
  const [seller, setSeller] = useState(receipt.seller ?? '')
  const [day, setDay] = useState(receipt.date ?? '')
  const [category, setCategory] = useState(receipt.category_id)
  const sum = useMoneyInput(receipt.total_minor)
  const isOther =
    seller.trim() !== (receipt.seller ?? '') ||
    day !== (receipt.date ?? '') ||
    sum.changed
  const changed = isOther || category !== receipt.category_id
  const valid =
    seller.trim() !== '' && day !== '' && day <= today && sum.minor !== null
  const about = [
    receipt.date ? pastDayText(receipt.date, today, language) : null,
    receipt.time?.slice(0, 5),
    receipt.address,
  ]
    .filter(Boolean)
    .join(', ')
  const submit = () => {
    if (!sum.check() || !valid) return
    onSave({
      ...receipt,
      seller: seller.trim(),
      date: day,
      total_minor: sum.minor,
      category_id: category,
      // With another day, sum or shop it is no longer the one that is here: the
      // server looks once more.
      here: receipt.here && !isOther,
    })
  }
  return (
    <GuardedSheet
      changed={changed}
      text={s('sheet.unsaved')}
      canSave={valid}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="grid gap-1">
          <DialogTitle>{s('read.receipt')}</DialogTitle>
          {about ? (
            <p className="text-sm/5 break-words text-muted-foreground">
              {about}
            </p>
          ) : null}
        </div>
        <Field
          label={s('read.seller')}
          value={seller}
          maxLength={NAME_MAX}
          autoComplete="off"
          error={seller.trim() === '' ? s('fields.noName') : undefined}
          onChange={({ target }) => setSeller(target.value)}
        />
        <Field {...sum.field} label={s('fields.sum')} />
        <Field
          type="date"
          label={s('fields.date')}
          value={day}
          max={today}
          error={
            day === ''
              ? t('weight.noDate')
              : day > today
                ? t('weight.future')
                : undefined
          }
          onChange={({ target }) => setDay(target.value)}
        />
        <PickTitle>{s('fields.category')}</PickTitle>
        {known ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('read.known', {
              category: of(receipt.category_id)?.name ?? s('read.noCategory'),
            })}
          </p>
        ) : (
          <CategoryChips
            value={category}
            onChange={setCategory}
            none={s('read.askLater')}
          />
        )}
        {items.length > 0 ? (
          <div className="divide-y divide-(--outline-variant)">
            {items.map((item, index) => (
              <Row
                key={index}
                className="min-h-12"
                title={boughtText(s, item, currency, language)}
                value={moneyText(item.total_minor, currency, language)}
              />
            ))}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="submit">{t('common.save')}</Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
    </GuardedSheet>
  )
}
