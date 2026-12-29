import { useTranslation } from 'react-i18next'
import { useGetStorageOverview } from '@/api/generated'
import { Skeleton } from '@/components/Skeleton'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import type { ReminderWindowProps } from '@/reminders/kinds'
import { Question } from './Question'
import { addStorageTexts } from './texts'

addStorageTexts()

/** The questions of the storage over Today. The reminder leaves with the last answer. */
export default function CheckSheet({
  today,
  onClose,
}: Omit<ReminderWindowProps, 'open'>) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const { data, error } = useGetStorageOverview()
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle className="pr-10">
          {r('kinds.storage.check.title')}
        </DialogTitle>
        {data ? (
          <div className="divide-y divide-(--outline-variant)">
            {data.doubtful.map((item) => (
              <Question key={item.id} item={item} today={today} />
            ))}
          </div>
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : (
          <Skeleton shape="rows" count={2} />
        )}
      </DialogContent>
    </Dialog>
  )
}
