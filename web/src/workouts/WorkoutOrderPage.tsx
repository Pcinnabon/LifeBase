import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useGetWorkoutsToday, type TodayProgram } from '@/api/generated'
import { useSaveProfile } from '@/auth/session'
import { Block } from '@/components/Block'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { moved } from '@/components/sortable'
import { SortableList } from '@/components/SortableList'
import { BarSave } from '@/layout/BarSave'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { scheduleText } from './format'
import { useInOrder } from './programOrder'

const BACK = '/workouts'

/** Which of today's workouts comes first on Today. */
export function WorkoutOrderPage() {
  const today = useGetWorkoutsToday()
  const inOrder = useInOrder()
  if (today.data) {
    return (
      <Order
        saved={inOrder(
          today.data.programs.filter((item) => item.kind === 'program'),
        )}
      />
    )
  }
  return (
    <Frame>
      {today.isError ? (
        <LoadFailed error={today.error} onRetry={() => void today.refetch()} />
      ) : (
        <PageLoading />
      )}
    </Frame>
  )
}

function Frame({
  tools,
  children,
}: {
  tools?: React.ReactNode
  children: React.ReactNode
}) {
  const { t } = useTranslation('today')
  return (
    <Page
      title={t('order')}
      section="workouts"
      back={BACK}
      close={useCloseTarget()}
      tools={tools}
    >
      {children}
    </Page>
  )
}

function Order({ saved }: { saved: TodayProgram[] }) {
  const { t, i18n } = useTranslation()
  const { t: day } = useTranslation('today')
  const navigate = useNavigate()
  const save = useSaveProfile()
  // Only the moved order is kept here: what is on the server may still change.
  const [ids, setIds] = useState<string[]>()
  const [done, setDone] = useState(false)
  const items = ids
    ? ids
        .map((id) => saved.find((item) => item.program_id === id))
        .filter((item) => item !== undefined)
    : saved
  const changed = !done && items.some((item, index) => item !== saved[index])
  const store = () =>
    save.mutateAsync({
      data: { workout_program_order: items.map((item) => item.program_id) },
    })
  const saveAndLeave = () =>
    void store().then(
      () => setDone(true),
      // The reason stands above the list.
      () => undefined,
    )
  // The guard has to see that nothing is unsaved before the page is left.
  useEffect(() => {
    if (done) void navigate(BACK)
  }, [done, navigate])
  return (
    <Frame
      tools={
        <BarSave
          changed={changed}
          pending={save.isPending}
          onSave={saveAndLeave}
        />
      }
    >
      <Block>
        <p className="text-sm/5 text-muted-foreground">
          {items.length > 0 ? day('orderText') : day('orderEmpty')}
        </p>
        {save.error ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {day('orderFailed')}
          </p>
        ) : null}
        <SortableList
          items={items}
          itemKey={(item) => item.program_id}
          name={(item) => item.name}
          disabled={save.isPending}
          onMove={(from, to) =>
            setIds(
              moved(
                items.map((item) => item.program_id),
                from,
                to,
              ),
            )
          }
        >
          {(item) => (
            <>
              <strong className="block text-base/5.5 font-semibold">
                {item.name}
              </strong>
              <small className="mt-0.75 block text-sm/5 text-muted-foreground">
                {scheduleText(t, i18n.language, item.weekdays)}
              </small>
            </>
          )}
        </SortableList>
      </Block>
      <LeaveGuard changed={changed} text={day('orderUnsaved')} onSave={store} />
    </Frame>
  )
}
