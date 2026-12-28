import { keepPreviousData } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getStockHint,
  listStockItems,
  useListStockItems,
  type StockUnit,
} from '@/api/generated'
import { ChoiceRow, Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { sameName } from '@/components/names'
import { Remember } from '@/components/Remember'
import { SuggestField } from '@/components/SuggestField'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { quantityText } from '@/expenses/money'
import { amountText } from './amounts'
import { CategoryChips } from './CategoryChips'
import { HOWS, NAME_MAX } from './limits'
import { isReady, usualPack, type RowAnswer } from './receiptAnswers'
import { useAmountInput } from './useAmountInput'
import { useCategoryChoice } from './useCategoryChoice'

/** As many as may have the same words in their names. */
const FOUND = 20

/** What a row of a receipt is: something the household keeps, something new, or nothing
 * to keep. */
export function RowSheet({
  title,
  quantity,
  code,
  answer: start,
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
  saving?: boolean
  error?: string | null
  onSave: (answer: RowAnswer) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const [said, say] = useState(start)
  const change = (changes: Partial<RowAnswer>) =>
    say((now) => ({ ...now, ...changes }))
  const { choice } = said
  /** The name of a thing at home, as it is typed. */
  const [typed, setTyped] = useState(start.item?.name ?? '')
  /** What was typed as the amount of one, and for which thing. */
  const [typedPack, setTypedPack] = useState({ of: '', pack: 0 })
  const words = typed.trim()
  const search = useListStockItems(
    { q: words, limit: FOUND, offset: 0 },
    {
      query: {
        enabled: choice === 'known' && words !== '',
        placeholderData: keepPreviousData,
      },
    },
  )
  const found = words ? (search.data?.items ?? []) : []
  const item =
    sameName(said.item ? [said.item, ...found] : found, typed) ?? null
  const unit = choice === 'known' ? (item?.unit ?? null) : said.unit
  const packOf = choice === 'known' ? (item?.id ?? '') : `new-${unit}`
  /** What is known of one: a pack of another unit would mean nothing. */
  const offeredPack = () => {
    if (choice !== 'known' || !item)
      return unit === start.unit ? start.pack : usualPack(unit)
    const isSaid = code ? item.id === start.item?.id : item.unit === start.unit
    return isSaid ? start.pack : (item.pack ?? 1)
  }
  const pack = typedPack.of === packOf ? typedPack.pack : offeredPack()
  const answer: RowAnswer = { ...said, item, pack }
  const category = useCategoryChoice(said.categoryId, (categoryId) =>
    change({ categoryId }),
  )
  const isSaving = saving || category.pending
  const save = async () => {
    if (!isReady(answer) || isSaving) return
    const categoryId =
      choice === 'new' ? await category.settle() : said.categoryId
    if (categoryId !== undefined) onSave({ ...answer, categoryId })
  }
  /** The name of a scanned thing says how such things are usually kept, unless that was
   * chosen already. */
  const hint = async () => {
    const name = said.name.trim()
    if (!name) return
    try {
      const { items } = await listStockItems({
        q: name,
        limit: FOUND,
        offset: 0,
      })
      const same = sameName(items, name)
      if (same) {
        setTyped(same.name)
        change({ choice: 'known', item: same })
      } else if (said.unit === start.unit && !said.categoryId) {
        const kind = await getStockHint({ name })
        change({
          unit: kind.unit,
          categoryId: kind.category_id,
          shelfDays: kind.shelf_days,
        })
      }
    } catch {
      // The form works without it.
    }
  }
  const choices = [
    { value: 'known', about: 'known' },
    { value: 'new', about: code ? 'scanned' : 'new' },
    ...(code ? [] : [{ value: 'skip', about: 'skip' } as const]),
  ] as const
  const isUnknown =
    choice === 'known' &&
    words !== '' &&
    item === null &&
    search.isSuccess &&
    !search.isPlaceholderData &&
    found.length === 0
  return (
    <GuardedSheet
      changed={
        said !== start ||
        typed !== (start.item?.name ?? '') ||
        !!category.draft?.trim()
      }
      text={s('row.unsaved')}
      canSave={isReady(answer)}
      saving={isSaving}
      onSave={() => void save()}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          void save()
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
        <div
          role="group"
          aria-label={s('row.choice')}
          className="-mx-3 grid gap-1"
        >
          {choices.map(({ value, about }) => (
            <ChoiceRow
              key={value}
              selected={value === choice}
              detail={s(`row.about.${about}`)}
              onSelect={() => change({ choice: value })}
            >
              {s(`row.${value}`)}
            </ChoiceRow>
          ))}
        </div>
        {choice === 'known' ? (
          <SuggestField
            label={s('row.item')}
            names={found.map(({ name }) => name)}
            value={typed}
            maxLength={NAME_MAX}
            error={isUnknown ? s('row.noItem') : undefined}
            onChange={setTyped}
          />
        ) : null}
        {choice === 'new' ? (
          <>
            <Field
              label={s('item.name')}
              value={said.name}
              maxLength={NAME_MAX}
              autoComplete="off"
              onChange={({ target }) => change({ name: target.value })}
              onBlur={code ? () => void hint() : undefined}
            />
            <Choices
              label={s('unit.label')}
              options={HOWS.map((value) => ({
                value,
                label: s(`unit.how.${value}`),
              }))}
              value={said.unit ?? 'level'}
              onChange={(value) =>
                change({ unit: value === 'level' ? null : value })
              }
            />
          </>
        ) : null}
        {choice !== 'skip' && unit ? (
          <Pack
            key={packOf}
            unit={unit}
            pack={pack}
            quantity={Math.abs(quantity)}
            isScanned={code !== undefined}
            onChange={(amount) => setTypedPack({ of: packOf, pack: amount })}
          />
        ) : null}
        {choice === 'new' ? <CategoryChips choice={category} /> : null}
        {code ? null : (
          <Remember
            label={s('row.rememberLabel')}
            text={s('row.remember')}
            checked={said.remember}
            onChange={(remember) => change({ remember })}
          />
        )}
        <DialogFooter>
          <Button type="submit" pending={isSaving} disabled={!isReady(answer)}>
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
