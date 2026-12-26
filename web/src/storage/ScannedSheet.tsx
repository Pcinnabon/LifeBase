import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { StockUnit } from '@/api/generated'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { PackageFields } from './PackageFields'
import { toAdd, type Scanned } from './scanned'
import { asPackages, usePackageInput } from './usePackageInput'

/** Exactly how much has come and until when it is good. */
export function ScannedSheet({
  line,
  onSave,
  onClose,
}: {
  line: Scanned
  onSave: (changes: Partial<Scanned>) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('storage')
  const unit: StockUnit = line.item?.unit ?? 'pcs'
  const come = usePackageInput(unit, asPackages(toAdd(line), line.pack))
  const [expires, setExpires] = useState(line.expiresOn ?? '')
  const isMeasured = !!line.item?.unit
  const canSave = !isMeasured || !!come.amount
  const save = () => {
    if (!canSave) return
    onSave({
      expiresOn: expires || null,
      // What was typed is over what a receipt has brought.
      ...(isMeasured && come.changed
        ? {
            total: line.received + (come.amount ?? 0),
            pack: come.pack ?? line.pack,
          }
        : {}),
    })
  }
  return (
    <GuardedSheet
      changed={come.changed || expires !== (line.expiresOn ?? '')}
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
        <DialogTitle>{line.item?.name}</DialogTitle>
        {isMeasured ? <PackageFields input={come} /> : null}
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
