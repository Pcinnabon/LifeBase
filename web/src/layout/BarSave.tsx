import { Check, LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/**
 * Saving a page that edits something: a tick in the top bar. It slides in with the first
 * change, waits while a value is wrong and turns into a spinner while saving. `form` is
 * the id of the page's form; without it the tick calls `onSave`.
 */
export function BarSave({
  changed,
  valid = true,
  pending = false,
  form,
  onSave,
}: {
  changed: boolean
  valid?: boolean
  pending?: boolean
  form?: string
  onSave?: () => void
}) {
  const { t } = useTranslation()
  if (!changed && !pending) return null
  return (
    <Button
      type={form ? 'submit' : 'button'}
      form={form}
      variant="ghost"
      size="icon"
      className="page-bar-save"
      aria-label={pending ? t('common.saving') : t('common.save')}
      aria-busy={pending || undefined}
      disabled={!valid || pending}
      onClick={onSave}
    >
      {pending ? <LoaderCircle className="animate-spin" /> : <Check />}
    </Button>
  )
}
