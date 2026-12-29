import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getStockHint,
  type ShoppingLineResponse,
  type StockUnit,
} from '@/api/generated'
import { ChoiceRow, Choices } from '@/components/Choices'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import type { NewThing } from './bought'
import { CategoryChips } from './CategoryChips'
import { HOWS, type How } from './limits'
import { PackageFields } from './PackageFields'
import { useCategoryChoice } from './useCategoryChoice'
import { asPackages, usePackageInput } from './usePackageInput'

/** What was only words in the list and is bought now: crossed out, or a thing to keep. */
export function WordsSheet({
  line,
  thing,
  onSave,
  onClose,
}: {
  line: ShoppingLineResponse
  /** What was said the last time. */
  thing: NewThing | undefined
  /** Without a thing it is only crossed out. */
  onSave: (thing: NewThing | undefined) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const [isKept, setIsKept] = useState(!!thing)
  const [how, setHow] = useState<How>(thing ? (thing.unit ?? 'level') : 'pcs')
  const [touched, setTouched] = useState(false)
  const [shelfDays, setShelfDays] = useState(thing?.shelfDays ?? null)
  const [categoryId, setCategoryId] = useState(thing?.categoryId ?? null)
  const category = useCategoryChoice(categoryId, (id) => {
    setTouched(true)
    setCategoryId(id)
  })
  const unit: StockUnit = how === 'level' ? 'pcs' : how
  const come = usePackageInput(
    unit,
    thing?.amount
      ? thing.unit === 'pcs'
        ? { count: thing.amount, size: null }
        : asPackages(thing.amount, thing.pack)
      : { count: line.amount ?? 1, size: null },
  )
  const canSave = !isKept || how === 'level' || !!come.amount
  /** The name says how such things are usually kept; what was chosen stays. */
  const keep = async () => {
    setIsKept(true)
    if (thing || isKept) return
    try {
      const usual = await getStockHint({ name: line.name })
      setShelfDays(usual.shelf_days)
      setCategoryId((now) => now ?? usual.category_id)
      // Never "by eye" on its own: the fields for how much would be gone.
      const { unit: usualUnit } = usual
      if (usualUnit) setHow((now) => (now === 'pcs' ? usualUnit : now))
    } catch {
      // The form works without it.
    }
  }
  const save = async () => {
    if (!canSave || category.pending) return
    if (!isKept) {
      onSave(undefined)
      return
    }
    const chosen = await category.settle()
    if (chosen === undefined) return
    const isMeasured = how !== 'level'
    onSave({
      unit: isMeasured ? how : null,
      amount: isMeasured ? come.amount : null,
      pack: isMeasured ? come.pack : null,
      categoryId: chosen,
      shelfDays,
    })
  }
  return (
    <GuardedSheet
      changed={
        isKept !== !!thing ||
        touched ||
        come.changed ||
        !!category.draft?.trim()
      }
      text={s('row.unsaved')}
      canSave={canSave}
      saving={category.pending}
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
        <DialogTitle>{line.name}</DialogTitle>
        <div
          role="group"
          aria-label={s('row.choice')}
          className="-mx-3 grid gap-1"
        >
          <ChoiceRow
            selected={!isKept}
            detail={s('cart.crossOutText')}
            onSelect={() => setIsKept(false)}
          >
            {s('cart.crossOut')}
          </ChoiceRow>
          <ChoiceRow
            selected={isKept}
            detail={s('cart.keepText')}
            onSelect={() => void keep()}
          >
            {s('cart.keep')}
          </ChoiceRow>
        </div>
        {isKept ? (
          <>
            <Choices
              label={s('unit.label')}
              options={HOWS.map((value) => ({
                value,
                label: s(`unit.how.${value}`),
              }))}
              value={how}
              onChange={(value) => {
                setTouched(true)
                setHow(value)
              }}
            />
            {how === 'level' ? (
              <p className="text-sm/5 text-muted-foreground">
                {s('unit.levelText')}
              </p>
            ) : (
              <PackageFields input={come} mayBeSized />
            )}
            <CategoryChips choice={category} />
          </>
        ) : null}
        <DialogFooter>
          <Button type="submit" pending={category.pending} disabled={!canSave}>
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
