import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { UnsavedDialog } from './UnsavedDialog'
import { useWarnOnUnload } from './useWarnOnUnload'

/**
 * A sheet with a form in it. Every way of closing it (Cancel, a tap outside, Escape, a
 * swipe down, Back of the browser or the phone) asks first when something was changed;
 * without changes it just closes. Cancel is a `DialogClose`, so it goes the same way.
 */
export function GuardedSheet({
  changed,
  text,
  canSave,
  saving = false,
  onSave,
  onClose,
  children,
}: {
  changed: boolean
  /** What has not been saved. */
  text: string
  /** False while a value is wrong: then the sheet can only be closed without saving. */
  canSave: boolean
  /** Saving takes a while: the sheet stays until it ends. */
  saving?: boolean
  /** Saves and closes the sheet. */
  onSave: () => void
  onClose: () => void
  children: ReactNode
}) {
  const [closing, setClosing] = useState(false)
  useWarnOnUnload(changed)
  // Back closes the sheet, not the page under it.
  const blocker = useBlocker(true)
  const wentBack = blocker.state === 'blocked'
  const asking = changed && !saving && (closing || wentBack)
  const stay = () => {
    setClosing(false)
    blocker.reset?.()
  }
  const onBack = useEffectEvent(() => {
    if (asking) return
    blocker.reset?.()
    if (!saving) onClose()
  })
  useEffect(() => {
    if (wentBack) onBack()
  }, [wentBack])
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open || saving) return
        if (changed) setClosing(true)
        else onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        {children}
      </DialogContent>
      <UnsavedDialog
        open={asking}
        text={text}
        canSave={canSave}
        saving={false}
        onSave={() => {
          stay()
          onSave()
        }}
        onDiscard={() => {
          stay()
          onClose()
        }}
        onStay={stay}
      />
    </Dialog>
  )
}
