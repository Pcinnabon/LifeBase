import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useMarkMissedDays, type ProgramSummary } from '@/api/generated'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { errorMessage } from '@/i18n/errors'
import { useRefreshWorkouts } from './cache'
import { REASONS, type Reason } from './calendarStatus'

/** Marks the missed days of a period with one reason, for example a week of illness. */
export function PeriodDialog({
  open,
  onOpenChange,
  today,
  programs,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: string
  programs: ProgramSummary[]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet>
        {open ? (
          <PeriodForm
            today={today}
            programs={programs}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function PeriodForm({
  today,
  programs,
  onDone,
}: {
  today: string
  programs: ProgramSummary[]
  onDone: () => void
}) {
  const { t } = useTranslation()
  const refresh = useRefreshWorkouts()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [reason, setReason] = useState<Reason | ''>('skipped_unable')
  const [programId, setProgramId] = useState('')
  const mark = useMarkMissedDays({
    mutation: {
      onSuccess: () => {
        void refresh()
        onDone()
      },
    },
  })
  const ready = from !== '' && to !== '' && from <= to && to <= today
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (ready) {
      mark.mutate({
        data: {
          from,
          to,
          status: reason === '' ? null : reason,
          program_id: programId === '' ? null : programId,
        },
      })
    }
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('workouts.calendar.period.title')}</DialogTitle>
        <DialogDescription>
          {t('workouts.calendar.period.text')}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="period-from">
            {t('workouts.calendar.period.from')}
          </Label>
          <Input
            id="period-from"
            type="date"
            max={today}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="period-to">{t('workouts.calendar.period.to')}</Label>
          <Input
            id="period-to"
            type="date"
            max={today}
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="period-reason">
          {t('workouts.calendar.period.reason')}
        </Label>
        <NativeSelect
          id="period-reason"
          className="w-full"
          value={reason}
          onChange={(event) => {
            const value = REASONS.find((item) => item === event.target.value)
            setReason(value ?? '')
          }}
        >
          {REASONS.map((item) => (
            <option key={item} value={item}>
              {t(`workouts.calendar.status.${item}`)}
            </option>
          ))}
          <option value="">{t('workouts.calendar.period.clear')}</option>
        </NativeSelect>
      </div>
      {programs.length > 1 ? (
        <div className="space-y-2">
          <Label htmlFor="period-program">
            {t('workouts.calendar.period.program')}
          </Label>
          <NativeSelect
            id="period-program"
            className="w-full"
            value={programId}
            onChange={(event) => setProgramId(event.target.value)}
          >
            <option value="">
              {t('workouts.calendar.period.allPrograms')}
            </option>
            {programs.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      {mark.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, mark.error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={!ready} pending={mark.isPending}>
          {t('workouts.calendar.period.submit')}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
