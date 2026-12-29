import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import {
  useGetErrand,
  useUpdateErrand,
  type ErrandDetails,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { useLeaveTo } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { errandAddress } from './addresses'
import { draftOf, isReady, updateOf } from './draft'
import { TitleFields } from './ErrandForm'
import { InnerPage } from './SectionPage'
import { StepsEditor } from './StepsEditor'
import { useLeaveSaved } from './useLeaveSaved'
import { useRefreshErrands } from './useRefreshErrands'

const FORM = 'errand'

/** The words of an errand: its name, its note and the lines of its checklist. The rest is
 * changed on the errand itself. */
export function EditPage() {
  const { t } = useTranslation('personal')
  const { errandId = '' } = useParams()
  const errand = useGetErrand(errandId)
  if (errand.data) return <Edit key={errandId} errand={errand.data} />
  return (
    <InnerPage title={t('errand.edit')} back={errandAddress(errandId)}>
      {errand.isError ? (
        <LoadFailed
          error={errand.error}
          onRetry={() => void errand.refetch()}
        />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

function Edit({ errand }: { errand: ErrandDetails }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const refresh = useRefreshErrands()
  const leave = useLeaveTo()
  const back = errandAddress(errand.id)
  const { saved, onSaved } = useLeaveSaved(back)
  // What the form started with: a refresh in the background does not move it.
  const [before] = useState(() => draftOf(errand))
  const [draft, setDraft] = useState(before)
  const update = useUpdateErrand({ mutation: { onSuccess: refresh } })
  const body = updateOf(before, draft)
  const changed = Object.keys(body).length > 0
  const save = () =>
    update.mutateAsync({
      errandId: errand.id,
      data: { ...body, for_series: !!errand.repeat },
    })
  const change = (next: Partial<typeof draft>) =>
    setDraft((now) => ({ ...now, ...next }))
  return (
    <InnerPage
      title={s('errand.edit')}
      back={back}
      tools={
        <BarSave
          form={FORM}
          changed={changed}
          valid={isReady(draft) && online}
          pending={update.isPending}
        />
      }
    >
      {update.error ? (
        <Block>
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        </Block>
      ) : null}
      <form
        id={FORM}
        noValidate
        className="contents"
        onSubmit={(event) => {
          event.preventDefault()
          if (!isReady(draft) || update.isPending || !online) return
          if (!changed) {
            leave(back)
            return
          }
          save().then(onSaved, () => undefined)
        }}
      >
        <TitleFields draft={draft} checked onChange={change} />
      </form>
      <StepsEditor
        steps={draft.steps}
        onChange={(steps) => change({ steps })}
      />
      {errand.repeat ? (
        <p className="px-4 text-sm/5 text-muted-foreground md:px-7">
          {s('errand.forSeries')}
        </p>
      ) : null}
      <LeaveGuard
        changed={changed && !saved}
        text={s('fields.unsaved')}
        canSave={online && isReady(draft)}
        onSave={save}
      />
    </InnerPage>
  )
}
