import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getStockHint,
  type StockItemResponse,
  type StockUnit,
} from '@/api/generated'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Remember } from '@/components/Remember'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { quantityText } from '@/expenses/money'
import { amountText } from './amounts'
import { CategoryChips } from './CategoryChips'
import { HOWS, NAME_MAX } from './limits'
import { isReady, type RowAnswer } from './receiptAnswers'
import { useAmountInput } from './useAmountInput'

/** What a row of a receipt is: something the household keeps, something new, or nothing
 * to keep. */
export function RowSheet({
  title,
  quantity,
  code,
  answer: start,
  items,
  saving = false,
  error = null,
  onSave,
  onClose,
}: {
  /** What the receipt prints; without it the member has to say. */
  title: string | null
  quantity: number
  /** A scanned bar code instead of a row of a receipt: it is always remembered. */
  code?: string
  answer: RowAnswer
  items: StockItemResponse[]
  saving?: boolean
  error?: string | null
  onSave: (answer: RowAnswer) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const [answer, setAnswer] = useState(start)
  const change = (changes: Partial<RowAnswer>) =>
    setAnswer({ ...answer, ...changes })
  const { choice, itemId } = answer
  /** The name of a scanned thing says how such things are usually kept, unless that was
   * chosen already. */
  const hint = async () => {
    const name = answer.name.trim()
    const same = items.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    )
    if (same) {
      change({ choice: 'known', itemId: same.id, pack: same.pack ?? 1 })
    } else if (name && answer.unit === start.unit && !answer.categoryId) {
      const kind = await getStockHint({ name }).catch(() => null)
      if (!kind) return
      setAnswer((now) => ({
        ...now,
        unit: kind.unit,
        pack: kind.unit === 'g' || kind.unit === 'ml' ? 1000 : 1,
        categoryId: kind.category_id,
        shelfDays: kind.shelf_days,
      }))
    }
  }
  const known = items.find(({ id }) => id === itemId)
  const unit = choice === 'known' ? (known?.unit ?? null) : answer.unit
  const choices = (['known', 'new', 'skip'] as const).filter((value) =>
    value === 'known'
      ? items.length > 0
      : value === 'new' || code === undefined,
  )
  return (
    <GuardedSheet
      changed={answer !== start}
      text={s('item.unsaved')}
      canSave={isReady(answer)}
      saving={saving}
      onSave={() => onSave(answer)}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          if (isReady(answer)) onSave(answer)
        }}
      >
        <div className="grid gap-1">
          <DialogTitle>
            {title || s(code ? 'scan.unknown' : 'receipts.unnamed')}
          </DialogTitle>
          {title && !code ? null : (
            <p className="text-sm/5 text-muted-foreground">
              {code ?? s('receipts.unnamedText')}
            </p>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Choices
          label={s('row.choice')}
          options={choices.map((value) => ({
            value,
            label: s(`row.${value}`),
          }))}
          value={choice}
          onChange={(value) => change({ choice: value })}
        />
        {choice === 'skip' ? (
          <p className="text-sm/5 text-muted-foreground">{s('row.skipText')}</p>
        ) : null}
        {choice === 'known' ? (
          <div className="grid gap-1">
            <Label htmlFor="row-item">{s('row.item')}</Label>
            <NativeSelect
              id="row-item"
              className="w-full"
              value={itemId ?? ''}
              onChange={({ target }) => {
                const found = items.find(({ id }) => id === target.value)
                change({
                  itemId: found?.id ?? null,
                  // A pack of the former unit means nothing for another one.
                  pack:
                    found && found.unit !== unit
                      ? (found.pack ?? 1)
                      : answer.pack,
                })
              }}
            >
              <NativeSelectOption value="">
                {s('row.choose')}
              </NativeSelectOption>
              {items.map(({ id, name }) => (
                <NativeSelectOption key={id} value={id}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : null}
        {choice === 'new' ? (
          <>
            <Field
              label={s('item.name')}
              value={answer.name}
              maxLength={NAME_MAX}
              autoComplete="off"
              error={answer.name.trim() ? undefined : s('item.noName')}
              onChange={({ target }) => change({ name: target.value })}
              onBlur={code ? () => void hint() : undefined}
            />
            <Choices
              label={s('unit.label')}
              options={HOWS.map((value) => ({
                value,
                label: s(`unit.how.${value}`),
              }))}
              value={answer.unit ?? 'level'}
              onChange={(value) =>
                change({
                  unit: value === 'level' ? null : value,
                  // A kilogram or a litre is what shops sell by.
                  pack: value === 'g' || value === 'ml' ? 1000 : 1,
                })
              }
            />
            <CategoryChips
              value={answer.categoryId}
              onChange={(categoryId) => change({ categoryId })}
            />
          </>
        ) : null}
        {choice !== 'skip' && unit ? (
          <Pack
            key={`${unit}-${itemId}-${choice}`}
            unit={unit}
            pack={answer.pack}
            quantity={Math.abs(quantity)}
            isScanned={code !== undefined}
            onChange={(pack) => change({ pack })}
          />
        ) : null}
        {code ? null : (
          <Remember
            label={s('row.rememberLabel')}
            text={s('row.remember')}
            checked={answer.remember}
            onChange={(remember) => change({ remember })}
          />
        )}
        <DialogFooter>
          <Button type="submit" pending={saving} disabled={!isReady(answer)}>
            {t('common.save')}
          </Button>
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

/** A carton of 900 ml, a kilogram, ten eggs. */
function Pack({
  unit,
  pack,
  quantity,
  isScanned,
  onChange,
}: {
  unit: StockUnit
  pack: number
  quantity: number
  isScanned: boolean
  onChange: (pack: number) => void
}) {
  const { t, i18n } = useTranslation('storage')
  const { language } = i18n
  const input = useAmountInput(unit, pack)
  const { onChange: type, ...field } = input.field
  return (
    <Field
      {...field}
      label={`${t(isScanned ? 'scan.pack' : 'row.pack')}, ${t(`unit.names.${unit}`)}`}
      hint={t(isScanned ? 'scan.packHint' : 'row.packHint', {
        quantity: quantityText(quantity, language),
        total: amountText(Math.round(quantity * pack), unit, t, language),
      })}
      onChange={(event) => {
        type(event)
        const amount = input.parse(event.target.value)
        if (amount) onChange(amount)
      }}
    />
  )
}
