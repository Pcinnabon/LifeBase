import { Pencil, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Block, RowLink } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useFirstVisit } from '@/profile/useFirstVisit'
import { NEW_BY_ASSISTANT, NEW_EDITOR, NEW_PREVIEW, TODAY } from './addresses'
import type { Handover } from './programs/handover'
import { SampleRows } from './programs/SamplesPage'

/** The first visit to the section: something to train by, or a look around first. The
 * first program made from here ends the setup (NewScheduleSheet). */
export function SetupPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const navigate = useNavigate()
  const close = useCloseTarget()
  const { first, save, finish } = useFirstVisit('workouts')
  const from = openedFrom(location)
  if (!first && !save.isPending) return <Navigate to={TODAY} replace />
  return (
    <Page title={t('sections.workouts.title')} section="workouts" close={close}>
      <SampleRows
        heading={
          <div className="pt-3 pb-1">
            <Lead title={s('setup.title')}>{s('setup.text')}</Lead>
          </div>
        }
        linkOf={(document) => ({
          to: NEW_PREVIEW,
          state: { ...from, handover: { document } satisfies Handover },
        })}
      />
      <Block
        rows
        title={s('setup.own')}
        actions={
          <>
            {save.error ? (
              <p role="alert" className="text-sm text-destructive lg:w-full">
                {errorMessage(t, save.error)}
              </p>
            ) : null}
            <Button
              variant="ghost"
              pending={save.isPending}
              onClick={() =>
                finish(() => void navigate(TODAY, { replace: true }))
              }
            >
              {s('setup.skip')}
            </Button>
          </>
        }
      >
        <RowLink
          section="workouts"
          icon={Sparkles}
          title={s('add.assistant')}
          detail={s('add.assistantText')}
          to={NEW_BY_ASSISTANT}
          state={from}
        />
        <RowLink
          section="workouts"
          icon={Pencil}
          title={s('add.scratch')}
          detail={s('add.scratchText')}
          to={NEW_EDITOR}
          state={from}
        />
      </Block>
    </Page>
  )
}
