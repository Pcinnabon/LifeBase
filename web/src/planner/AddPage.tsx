import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { useCreatePlanItem } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { openerOf, useLeaveTo } from '@/layout/goBack'
import { todayIn } from '@/workouts/format'
import { dayAddress, PLANNER, SOMEDAY } from './addresses'
import { FilmForm } from './FilmForm'
import { ItemForm } from './ItemForm'
import { NEW } from './itemValues'
import { InnerPage } from './SectionPage'
import { useRefreshPlan } from './useRefreshPlan'

/** Something new: an errand of one's own, or a movie from a watchlist. The other sections
 * bring their items themselves. */
export function AddPage() {
  const { t } = useTranslation('planner')
  const user = useCurrentUser()
  const [query] = useSearchParams()
  const [what, setWhat] = useState<'errand' | 'film'>('errand')
  const location = useLocation()
  const leave = useLeaveTo()
  const refresh = useRefreshPlan()
  const today = todayIn(user.timezone)
  const day = query.get('day')
  const back = openerOf(location, PLANNER)
  /** To the page it was opened from, or to the day the new item stands on. */
  const done = (where: string | null) => {
    const from = back.split('?')[0]
    leave(
      where === null
        ? SOMEDAY
        : from === PLANNER && where !== (day ?? today)
          ? dayAddress(where === today ? undefined : where)
          : back,
    )
    return refresh()
  }
  const create = useCreatePlanItem({
    mutation: { onSuccess: ({ day: where }) => done(where) },
  })
  return (
    <InnerPage title={t('add.title')} back={back}>
      {user.enabled_sections.includes('watchlist') ? (
        <Block>
          <Choices
            label={t('add.what')}
            value={what}
            onChange={setWhat}
            options={[
              { value: 'errand', label: t('add.errand') },
              { value: 'film', label: t('add.film') },
            ]}
          />
        </Block>
      ) : null}
      {what === 'film' ? (
        <FilmForm day={day ?? today} onDone={done} />
      ) : (
        <ItemForm
          initial={{ ...NEW, day, start: query.get('start') }}
          pending={create.isPending}
          error={create.error}
          submit={t('add.submit')}
          onSubmit={(data) => create.mutate({ data })}
        />
      )}
    </InnerPage>
  )
}
