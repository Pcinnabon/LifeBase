import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExpenseReceiptRead } from '@/api/generated'
import { Row } from '@/components/Block'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { moneyText, quantityText } from './money'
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
          <DialogTitle>{s('assistant.receipt')}</DialogTitle>
          {receipt.address ? (
            <p className="text-sm/5 break-words text-muted-foreground">
              {receipt.address}
            </p>
          ) : null}
        </div>
        <Field
          label={s('assistant.seller')}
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
        {known ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('assistant.known', {
              category:
                of(receipt.category_id)?.name ?? s('assistant.noCategory'),
            })}
          </p>
        ) : (
          <CategoryChips
            value={category}
            onChange={setCategory}
            none={s('assistant.askLater')}
          />
        )}
        {items.length > 0 ? (
          <section>
            <h3 className="pb-1 text-base font-bold">{s('tabs.products')}</h3>
            <div className="divide-y divide-(--outline-variant)">
              {items.map(({ name, quantity = 1, total_minor }, index) => (
                <Row
                  key={index}
                  title={name ?? s('products.unnamed')}
                  detail={
                    quantity === 1
                      ? null
                      : s('products.amount', {
                          quantity: quantityText(quantity, language),
                          price: moneyText(
                            Math.round(total_minor / quantity),
                            currency,
                            language,
                          ),
                        })
                  }
                  value={moneyText(total_minor, currency, language)}
                />
              ))}
            </div>
          </section>
        ) : null}
        <DialogFooter>
          <Button type="submit">{s('assistant.done')}</Button>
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
