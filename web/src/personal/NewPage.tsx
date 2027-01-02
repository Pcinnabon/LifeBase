import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { useCreateErrand } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block } from '@/components/Block'
import { LeaveGuard } from '@/components/LeaveGuard'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { openerOf } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { dayText, todayIn } from '@/workouts/format'
import { HOME } from './addresses'
import { createOf, EMPTY, isReady, type Draft } from './draft'
import { ErrandForm } from './ErrandForm'
import { useLeaveSaved } from './useLeaveSaved'
import { useRefreshErrands } from './useRefreshErrands'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/
const FORM = 'errand'

/** A new errand. The list it was opened from gives its day or its label, and the plan its
 * day and time. */
export function NewPage() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const today = todayIn(useCurrentUser().timezone)
  const [params] = useSearchParams()
  const location = useLocation()
  // The screens over this page have an opener of their own: this very page.
  const [back] = useState(() => openerOf(location, HOME))
  const refresh = useRefreshErrands()
  const { saved, onSaved } = useLeaveSaved(back)
  const [initial] = useState<Draft>(() => {
    const asked = params.get('date') ?? ''
    const date = ISO_DAY.test(asked) ? asked : ''
    const time = params.get('time') ?? ''
    const label = params.get('label')
    return {
      ...EMPTY,
      title: params.get('title') ?? '',
      date,
      time: date && CLOCK.test(time) ? time : '',
      labelIds: label ? [label] : [],
    }
  })
  const [draft, setDraft] = useState(initial)
  const [checked, setChecked] = useState(false)
  // Sent again after a lost answer, the same errand is not added twice.
  const [id] = useState(() => crypto.randomUUID())
  const create = useCreateErrand({
    mutation: {
      onSuccess: (errand) => {
        showToast({
          text: errand.date
            ? s('add.addedOn', { day: dayText(errand.date, i18n.language) })
            : s('add.added'),
          section: 'personal',
        })
        return refresh()
      },
    },
  })
  const save = () => create.mutateAsync({ data: { ...createOf(draft), id } })
  return (
    <>
      <ErrandForm
        id={FORM}
        title={s('add.title')}
        back={back}
        tools={
          <BarSave
            changed={isReady(draft)}
            form={FORM}
            valid={online}
            pending={create.isPending}
          />
        }
        draft={draft}
        today={today}
        checked={checked}
        templates
        onChange={(change) => setDraft((now) => ({ ...now, ...change }))}
        onSubmit={() => {
          setChecked(true)
          if (!isReady(draft) || create.isPending || !online) return
          save().then(onSaved, () => undefined)
        }}
      >
        {create.error ? (
          <Block>
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, create.error)}
            </p>
          </Block>
        ) : null}
      </ErrandForm>
      <LeaveGuard
        changed={draft !== initial && !saved}
        text={s('fields.unsaved')}
        canSave={online && isReady(draft)}
        onSave={save}
      />
    </>
  )
}
