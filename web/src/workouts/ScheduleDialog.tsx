import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { scheduleFits, type Schedule } from './format'
import { ScheduleFields } from './ScheduleFields'

/** Asks for a program's days and start date: to reschedule, restore or start over. */
export function ScheduleDialog({
  open,
  onOpenChange,
  title,
  description,
  submit,
  workoutsPerWeek,
  initial,
  pending,
  error,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  submit: string
  workoutsPerWeek: number | null
  initial: Schedule
  pending: boolean
  error: unknown
  onSubmit: (schedule: Schedule) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        {/* Mounted only while open, so it starts from the program's current days. */}
        {open ? (
          <ScheduleForm
            title={title}
            description={description}
            submit={submit}
            workoutsPerWeek={workoutsPerWeek}
            initial={initial}
            pending={pending}
            error={error}
            onSubmit={onSubmit}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ScheduleForm({
  title,
  description,
  submit,
  workoutsPerWeek,
  initial,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  title: string
  description?: string
  submit: string
  workoutsPerWeek: number | null
  initial: Schedule
  pending: boolean
  error: unknown
  onSubmit: (schedule: Schedule) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [schedule, setSchedule] = useState(initial)
  const ready = scheduleFits(schedule, workoutsPerWeek)
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (ready) {
      onSubmit(schedule)
    }
  }
  return (
    <form onSubmit={send} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description ? (
          <DialogDescription>{description}</DialogDescription>
        ) : null}
      </DialogHeader>
      <ScheduleFields
        value={schedule}
        onChange={setSchedule}
        workoutsPerWeek={workoutsPerWeek}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={!ready} pending={pending}>
          {submit}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
