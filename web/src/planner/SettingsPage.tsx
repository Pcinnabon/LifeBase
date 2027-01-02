import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetPlanHours,
  usePutPlanHours,
  type PlanHours,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { TimeField } from '@/components/TimeField'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { InnerPage } from './PlanPage'
import { usePeople } from './usePeople'
import { useRefreshPlan } from './useRefreshPlan'

/** The member's usual hours and the people who help. */
export function SettingsPage() {
  const { t } = useTranslation('planner')
  const hours = useGetPlanHours()
  return (
    <InnerPage title={t('settings.title')}>
      {hours.data ? (
        <>
          <Hours initial={hours.data} />
          <People />
        </>
      ) : hours.isError ? (
        <LoadFailed error={hours.error} onRetry={() => void hours.refetch()} />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

/** A clock field cannot show "24:00": the end of the day is midnight there. */
const shownEnd = (end: string) => (end === '24:00' ? '00:00' : end)
const sentEnd = (end: string) => (end === '00:00' ? '24:00' : end)

function Hours({ initial: { day_start, day_end } }: { initial: PlanHours }) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const online = useOnline()
  const refresh = useRefreshPlan()
  const [initial] = useState({ day_start, day_end })
  const [hours, setHours] = useState(initial)
  const set = (changes: Partial<PlanHours>) =>
    setHours((before) => ({ ...before, ...changes }))
  const save = usePutPlanHours({
    mutation: {
      onSuccess: () => {
        showToast({ text: t('hours.saved') })
        return refresh()
      },
    },
  })
  const wrong = hours.day_start >= hours.day_end
  return (
    <Block title={t('hours.title')}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          if (!wrong) save.mutate({ data: hours })
        }}
      >
        <p className="text-sm/5 text-muted-foreground">{t('hours.text')}</p>
        <div className="grid grid-cols-2 gap-4">
          <TimeField
            required
            label={t('hours.dayStart')}
            title={t('hours.dayStartTitle')}
            value={hours.day_start}
            onChange={(time) => set({ day_start: time })}
          />
          <TimeField
            required
            label={t('hours.dayEnd')}
            title={t('hours.dayEndTitle')}
            value={shownEnd(hours.day_end)}
            onChange={(time) => set({ day_end: sentEnd(time) })}
          />
        </div>
        {wrong ? (
          <p role="alert" className="text-sm text-destructive">
            {t('hours.wrong')}
          </p>
        ) : null}
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(common, save.error)}
          </p>
        ) : null}
        <Button
          type="submit"
          pending={save.isPending}
          disabled={wrong || !online || hours === initial}
        >
          {common('common.save')}
        </Button>
      </form>
    </Block>
  )
}

/** The friends items can be handed to. */
function People() {
  const { t } = useTranslation('planner')
  const people = usePeople()
  return (
    <Block title={t('people.title')}>
      <p className="text-sm/5 text-muted-foreground">
        {t(people.length > 0 ? 'people.text' : 'people.none')}
      </p>
      {people.length > 0 ? (
        <div className="divide-y divide-(--outline-variant)">
          {people.map((person) => (
            <Row
              key={person.user_id}
              title={person.display_name}
              detail={`@${person.username}`}
            />
          ))}
        </div>
      ) : null}
    </Block>
  )
}
