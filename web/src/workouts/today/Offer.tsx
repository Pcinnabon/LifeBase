import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useKeepProgram,
  useUpdateProgram,
  type TodayProgram,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { updateAddress } from '../addresses'
import { useRefreshWorkouts } from '../cache'

/** An offer to change the program: after a long break, or when all of it is done.
 * Without an answer the program simply goes on. */
export function Offer({ item }: { item: TodayProgram }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const refresh = useRefreshWorkouts()
  const answered = { mutation: { onSuccess: () => refresh() } }
  const keep = useKeepProgram(answered)
  const repeat = useUpdateProgram(answered)
  const { program_id: programId, name, progress, break_days: days } = item
  const over = progress.over
  const error = keep.error ?? repeat.error
  return (
    <Block
      title={
        over
          ? s('today.overTitle', { name })
          : s('today.breakTitle', { count: days ?? 0 })
      }
    >
      <p>
        {over
          ? s('today.overText', { count: progress.total ?? progress.done })
          : s('today.breakText', { name })}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <div className="grid gap-2 lg:flex">
        <Button asChild variant="secondary">
          <Link to={updateAddress(programId)} state={openedFrom(location)}>
            {s(over ? 'today.overUpdate' : 'today.breakUpdate')}
          </Link>
        </Button>
        <Button
          variant="ghost"
          pending={keep.isPending || repeat.isPending}
          onClick={() =>
            over
              ? repeat.mutate({ programId, data: { starts_over: true } })
              : keep.mutate({ programId })
          }
        >
          {s(over ? 'today.overRepeat' : 'today.breakKeep')}
        </Button>
      </div>
    </Block>
  )
}
