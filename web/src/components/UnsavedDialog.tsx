import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

/** "Save changes?", asked by a page (LeaveGuard) or a sheet (GuardedSheet) that is left
 * with unsaved changes. A tap outside, Escape and Back mean "stay". */
export function UnsavedDialog({
  open,
  text,
  canSave,
  saving,
  onSave,
  onDiscard,
  onStay,
}: {
  open: boolean
  /** What has not been saved. */
  text: string
  canSave: boolean
  saving: boolean
  onSave: () => void
  onDiscard: () => void
  onStay: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onStay()
      }}
    >
      <DialogContent>
        <DialogTitle>{t('leaveGuard.title')}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
        <DialogFooter>
          <Button disabled={!canSave} pending={saving} onClick={onSave}>
            {t('common.save')}
          </Button>
          <Button variant="destructive" disabled={saving} onClick={onDiscard}>
            {t('leaveGuard.discard')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
