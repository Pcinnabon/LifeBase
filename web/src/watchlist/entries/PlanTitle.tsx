import { CalendarPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { usePlanTitle, type TitleResponse } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { ChoiceChip } from '@/components/Choices'
import { Field } from '@/components/Field'
import { TimeField } from '@/components/TimeField'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useDayName } from '@/planner/useDayName'
import { useRefreshPlan } from '@/planner/useRefreshPlan'
import { addDays, isoWeekday } from '@/workouts/calendarDates'
import { todayIn } from '@/workouts/format'
import type { Voice } from '../voice'

const SATURDAY = 6
/** When an evening with a movie usually begins. */
const EVENING = '21:00'

/** The way of a title into the plan of the day. */
export function PlanTitle({
  title,
  voice,
}: {
  title: TitleResponse
  voice: Voice
}) {
  const { t } = useTranslation('watchlist')
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <CalendarPlus aria-hidden="true" />
        {t('plan.button')}
      </Button>
      {open ? (
        <PlanSheet
          titleId={title.id}
          voice={voice}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}

/** On what day, and from what time if that is known. */
function PlanSheet({
  titleId,
  voice,
  onClose,
}: {
  titleId: string
  voice: Voice
  onClose: () => void
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('watchlist')
  const dayName = useDayName()
  const refresh = useRefreshPlan()
  const today = todayIn(useCurrentUser().timezone)
  const tomorrow = addDays(today, 1)
  const saturday = addDays(today, (SATURDAY - isoWeekday(today) + 7) % 7)
  const [day, setDay] = useState(today)
  const [other, setOther] = useState(false)
  const [start, setStart] = useState(EVENING)
  const plan = usePlanTitle({
    mutation: {
      onSuccess: (item) => {
        onClose()
        const name = dayName(item.day ?? day)
        showToast({
          text: item.start
            ? t('plan.said', { day: name, time: item.start })
            : t('plan.saidDay', { day: name }),
          section: 'watchlist',
        })
        return refresh()
      },
    },
  })
  const days = [
    ['today', today],
    ['tomorrow', tomorrow],
    ...(saturday > tomorrow ? [['saturday', saturday] as const] : []),
  ] as const
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{t(`plan.title_${voice}`)}</DialogTitle>
        <form
          noValidate
          className="grid grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (!day || plan.isPending) return
            plan.mutate({
              data: { title_id: titleId, day, start: start || null },
            })
          }}
        >
          <div
            role="group"
            aria-label={t('plan.day')}
            className="-mx-1 flex flex-wrap gap-1"
          >
            {days.map(([name, value]) => (
              <ChoiceChip
                key={name}
                selected={!other && day === value}
                onSelect={() => {
                  setOther(false)
                  setDay(value)
                }}
              >
                {t(`plan.${name}`)}
              </ChoiceChip>
            ))}
            <ChoiceChip selected={other} onSelect={() => setOther(true)}>
              {t('plan.other')}
            </ChoiceChip>
          </div>
          {other ? (
            <Field
              type="date"
              label={t('plan.day')}
              min={today}
              value={day}
              onChange={({ target }) => setDay(target.value)}
            />
          ) : null}
          <TimeField
            label={t('plan.start')}
            title={t('plan.startTitle')}
            value={start}
            onChange={setStart}
          />
          {plan.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(common, plan.error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" pending={plan.isPending} disabled={!day}>
              {t('plan.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
