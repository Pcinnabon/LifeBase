import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { StockUnit } from '@/api/generated'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import type { Bought } from './bought'
import { PackageFields } from './PackageFields'
import { asPackages, usePackageInput } from './usePackageInput'

/** Exactly how much of a thing has come and until when it is good. */
export function BoughtSheet({
  name,
  unit,
  bought: { amount, pack, expiresOn },
  onSave,
  onClose,
}: {
  name: string
  /** Null: it is watched by eye, so there is no amount. */
  unit: StockUnit | null
  bought: Bought
  onSave: (bought: Bought) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const come = usePackageInput(
    unit ?? 'pcs',
    amount === null ? { count: 1, size: pack } : asPackages(amount, pack),
  )
  const [expires, setExpires] = useState(expiresOn ?? '')
  const canSave = !unit || !!come.amount
  const save = () => {
    if (!canSave) return
    const isSaid = unit !== null && (come.changed || amount === null)
    onSave({
      amount: isSaid ? come.amount : amount,
      pack: isSaid ? (come.pack ?? pack) : pack,
      expiresOn: expires || null,
    })
  }
  return (
    <GuardedSheet
      changed={come.changed || expires !== (expiresOn ?? '')}
      text={s('item.unsaved')}
      canSave={canSave}
      onSave={save}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          save()
        }}
      >
        <DialogTitle>{name}</DialogTitle>
        {unit ? <PackageFields input={come} /> : null}
        <Field
          type="date"
          label={s('sheet.expires')}
          value={expires}
          onChange={({ target }) => setExpires(target.value)}
        />
        <DialogFooter>
          <Button type="submit" disabled={!canSave}>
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
