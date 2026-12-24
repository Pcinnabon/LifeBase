import { useTranslation } from 'react-i18next'
import type { TodayProgram } from '@/api/generated'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { versionsOf } from './plan'
import { useAmount } from './useAmount'
import type { useBegin } from './useBegin'

/** Starts a workout of today that is a row of a list: a tap by mistake starts nothing.
 * Where there is a short version, the member picks one of the two. */
export function StartDialog({
  item,
  start,
  begin,
  submit,
  open,
  onOpenChange,
}: {
  item: TodayProgram
  /** Instead of "Start". */
  submit?: string
  open: boolean
  onOpenChange: (open: boolean) => void
} & ReturnType<typeof useBegin>) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const amount = useAmount()
  const { full, short } = versionsOf(item)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{item.name}</DialogTitle>
        <DialogDescription>{amount(item.name, full)}</DialogDescription>
        {start.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, start.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button pending={start.isPending} onClick={() => begin()}>
            {submit ?? day('start')}
          </Button>
          {short ? (
            <Button
              variant="secondary"
              disabled={start.isPending}
              onClick={() => begin(short)}
            >
              {day('startShort', { count: short.minutes })}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
