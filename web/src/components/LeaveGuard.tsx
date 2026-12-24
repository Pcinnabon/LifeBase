import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'

/**
 * Asks "Save changes?" when a page with unsaved changes is left by Back, Close or a link.
 * Save saves and goes on; if that fails, the page stays and shows its own error. A tap
 * outside, Escape and Back keep the member on the page. Closing the tab is asked by the
 * browser itself.
 */
export function LeaveGuard({
  changed,
  text,
  canSave = true,
  onSave,
}: {
  changed: boolean
  /** What has not been saved. */
  text: string
  /** False while a value is wrong: then the page can only be left without saving. */
  canSave?: boolean
  /** Rejects when saving fails. */
  onSave: () => Promise<unknown>
}) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (!changed) return undefined
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [changed])

  async function save() {
    setSaving(true)
    try {
      await onSave()
      blocker.proceed?.()
    } catch {
      blocker.reset?.()
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open && !saving) blocker.reset?.()
      }}
    >
      <DialogContent>
        <DialogTitle>{t('leaveGuard.title')}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
        <DialogFooter>
          <Button
            disabled={!canSave}
            pending={saving}
            onClick={() => void save()}
          >
            {t('common.save')}
          </Button>
          <Button
            variant="destructive"
            disabled={saving}
            onClick={() => blocker.proceed?.()}
          >
            {t('leaveGuard.discard')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
