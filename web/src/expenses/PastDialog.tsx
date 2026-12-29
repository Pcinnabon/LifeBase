import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'

/** A changed answer always works for what comes later. What it has sorted before changes
 * only when the member says so. Both buttons save. */
export function PastDialog({
  name,
  from,
  to,
  count,
  pending,
  error,
  onSave,
  onClose,
}: {
  name: string
  /** The categories, when purchases of a shop only move between them. */
  from?: string
  to?: string
  /** How many hold the old answer. */
  count: number
  pending: boolean
  error: unknown
  onSave: (past: boolean) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const moves = from !== undefined && to !== undefined
  return (
    <AlertDialog
      open
      onOpenChange={() => {
        if (!pending) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {s(moves ? 'rules.pastTitle' : 'rules.pastTitleOther')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {moves
              ? `${s('rules.past', { count, name, from })} ${s('rules.newAnyway', { to })}`
              : `${s('rules.pastOther', { count })} ${s('rules.newAnywayOther')}`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <AlertDialogFooter>
          <Button pending={pending} onClick={() => onSave(true)}>
            {moves
              ? s('rules.changePast', { count })
              : s('rules.changePastOther', { count })}
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => onSave(false)}
          >
            {s('rules.onlyNew')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
