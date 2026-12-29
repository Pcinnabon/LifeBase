import { useState } from 'react'
import { useBlocker } from 'react-router'
import { UnsavedDialog } from './UnsavedDialog'
import { useWarnOnUnload } from './useWarnOnUnload'

/**
 * Asks "Save changes?" when a page with unsaved changes is left by Back, Close or a link.
 * Save saves and goes on; if that fails, the page stays and shows its own error. Closing
 * the tab is asked by the browser itself. A page that opens a GuardedSheet takes the
 * guard away meanwhile: the router allows only one at a time.
 */
export function LeaveGuard({
  changed,
  text,
  title,
  save: saveLabel,
  discard,
  canSave = true,
  onSave,
}: {
  changed: boolean
  /** What has not been saved. */
  text: string
  /** Other words for a page that does not save, for example one that sends. */
  title?: string
  save?: string
  discard?: string
  /** False while a value is wrong: then the page can only be left without saving. */
  canSave?: boolean
  /** Rejects when saving fails. */
  onSave: () => Promise<unknown>
}) {
  const [saving, setSaving] = useState(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed && currentLocation.pathname !== nextLocation.pathname,
  )
  useWarnOnUnload(changed)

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
    <UnsavedDialog
      open={blocker.state === 'blocked'}
      text={text}
      title={title}
      save={saveLabel}
      discard={discard}
      canSave={canSave}
      saving={saving}
      onSave={() => void save()}
      onDiscard={() => blocker.proceed?.()}
      onStay={() => blocker.reset?.()}
    />
  )
}
