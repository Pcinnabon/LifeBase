import { ArrowDown, ArrowUp, GripVertical, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useGetWorkoutsToday, type TodayProgram } from '@/api/generated'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { PageLoading } from '@/components/PageLoading'
import { LoadFailed } from '@/components/LoadFailed'
import { useBegin } from './useBegin'
import { workoutTitle } from './place'

export function WorkoutOrderPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('arrival')
  // A cached profile may predate this preference.
  const profile: { workout_program_order?: string[] } = useCurrentUser()
  const order = profile.workout_program_order ?? []
  const today = useGetWorkoutsToday()
  const save = useSaveProfile()
  if (today.isPending) return <PageLoading />
  if (today.isError) {
    return (
      <LoadFailed error={today.error} onRetry={() => void today.refetch()} />
    )
  }
  const rank = new Map(order.map((id, index) => [id, index]))
  const programs = today.data.programs
    .filter((item) => item.kind === 'program')
    .sort(
      (a, b) =>
        (rank.get(a.program_id) ?? order.length) -
        (rank.get(b.program_id) ?? order.length),
    )
  const pending = programs.filter((item) => !item.session || item.session.open)
  function move(from: number, to: number) {
    if (save.isPending || to < 0 || from === to) return
    const ids = programs.map((item) => item.program_id)
    const [moved] = ids.splice(from, 1)
    ids.splice(to, 0, moved)
    save.mutate({ data: { workout_program_order: ids } })
  }
  return (
    <section className="grid gap-4 py-6" data-section="workouts">
      <h1 className="font-heading text-lg font-bold">{s('settings')}</h1>
      {pending.length > 1 && (
        <p className="text-sm text-muted-foreground">{s('hintOrder')}</p>
      )}
      {pending.map((item) => (
        <StartRow key={item.program_id} item={item} />
      ))}
      <h2 className="font-bold">{s('order')}</h2>
      {programs.length === 0 && <p>{t('workouts.emptyTitle')}</p>}
      {programs.length > 1 && <p>{s('drag')}</p>}
      {programs.map(({ program_id: id, name }, index) => (
        <div
          key={id}
          data-program={id}
          className="flex items-center gap-2 rounded-lg bg-card p-3"
        >
          {programs.length > 1 && (
            <span
              aria-hidden
              className="touch-none cursor-grab p-2 active:cursor-grabbing active:bg-tone-container"
              onPointerDown={(event) =>
                event.currentTarget.setPointerCapture(event.pointerId)
              }
              onPointerUp={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId))
                  return
                const target = document
                  .elementFromPoint(event.clientX, event.clientY)
                  ?.closest('[data-program]')
                  ?.getAttribute('data-program')
                move(
                  index,
                  programs.findIndex((item) => item.program_id === target),
                )
              }}
            >
              <GripVertical />
            </span>
          )}
          <strong className="min-w-0 flex-1 break-words">{name}</strong>
          {index > 0 && (
            <Button
              variant="secondary"
              className="size-11"
              pending={save.isPending}
              aria-label={s('up') + ' · ' + name}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp />
            </Button>
          )}
          {index < programs.length - 1 && (
            <Button
              variant="secondary"
              className="size-11"
              pending={save.isPending}
              aria-label={s('down') + ' · ' + name}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown />
            </Button>
          )}
        </div>
      ))}
      {save.error && <p role="alert">{errorMessage(t, save.error)}</p>}
    </section>
  )
}
function StartRow({ item }: { item: TodayProgram }) {
  const { t } = useTranslation()
  const { start, begin } = useBegin(item)
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4">
      <div className="min-w-28 flex-1 break-words">
        <strong>{item.name}</strong>
        <p className="text-sm text-muted-foreground">
          {workoutTitle(item.session?.planned ?? item.next_workout)}
        </p>
      </div>
      {item.session ? (
        <Button asChild variant="secondary">
          <Link to={`/workouts/sessions/${item.session.id}`}>
            <Play />
            {t('workouts.today.continue')}
          </Link>
        </Button>
      ) : (
        <Button
          variant="secondary"
          pending={start.isPending}
          onClick={() => begin()}
        >
          <Play />
          {t(
            item.scheduled
              ? 'workouts.today.start'
              : 'workouts.today.trainAnyway',
          )}
        </Button>
      )}
      {start.error && <p role="alert">{errorMessage(t, start.error)}</p>}
    </div>
  )
}
