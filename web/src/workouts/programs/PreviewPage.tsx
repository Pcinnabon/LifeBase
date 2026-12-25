import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  useGetProgram,
  useUpdateProgram,
  type ProgramCheck,
  type ProgramDocument,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { Lead } from '@/components/Lead'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import {
  NEW_BY_ASSISTANT,
  NEW_EDITOR,
  programAddress,
  PROGRAMS,
  updateAddress,
} from '../addresses'
import { useRefreshWorkouts } from '../cache'
import { draftOf } from '../editor/draft'
import { scheduleText } from '../format'
import { handoverOf, type Handover } from './handover'
import { mistakesRequest, mistakeText } from './mistakes'
import { NewScheduleSheet } from './NewScheduleSheet'
import { lengthText } from './words'
import { WorkoutsBlock } from './WorkoutsBlock'

/** So many mistakes fit on the page; the assistant gets all of them. */
const SHOWN_MISTAKES = 8

/** A program before it is used: a sample, a file or an assistant's answer. */
export function PreviewPage() {
  const { t } = useTranslation('workouts')
  const close = useCloseTarget()
  const location = useLocation()
  const { document: ready, check, programId } = handoverOf(location.state)
  const document = ready ?? check?.document
  const back = openerOf(location, PROGRAMS)
  const title = t(programId ? 'document.newVersion' : 'document.preview')
  const frame = { title, section: 'workouts', back, close } as const
  if (check?.problem === 'invalid') {
    return (
      <Page {...frame}>
        <Invalid check={check} programId={programId} />
      </Page>
    )
  }
  if (!document) {
    // Opened by a link or after the browser forgot the program.
    return (
      <Page {...frame}>
        <Summary
          art={<UnavailableArt />}
          title={t('document.gone')}
          text={t('document.goneText')}
        >
          <Button asChild>
            <Link to={PROGRAMS}>{t('programs.title')}</Link>
          </Button>
        </Summary>
      </Page>
    )
  }
  return (
    <Page {...frame}>
      <Block>
        <Head document={document} />
        {document.description ? (
          <p className="break-words whitespace-pre-line text-muted-foreground">
            {document.description}
          </p>
        ) : null}
        {check?.converted ? <Hint>{t('document.converted')}</Hint> : null}
        {check?.unknown_fields?.length ? (
          <Hint>
            {t('document.unknown', { fields: check.unknown_fields.join(', ') })}
          </Hint>
        ) : null}
      </Block>
      <WorkoutsBlock document={document} />
      {programId ? (
        <NewVersion document={document} programId={programId} />
      ) : (
        <StartIt document={document} />
      )}
    </Page>
  )
}

function Hint({ children }: { children: string }) {
  return <p className="text-sm/5 text-muted-foreground">{children}</p>
}

function Head({ document }: { document: ProgramDocument }) {
  const { t } = useTranslation('workouts')
  const { name, total_workouts: total, days_per_week: days } = document
  return (
    <Lead title={name} caption={lengthText(t, total)}>
      {days === 7
        ? t('document.everyDay')
        : days
          ? t('document.perWeek', { count: days })
          : null}
    </Lead>
  )
}

/** A new program: its days, then it starts. */
function StartIt({ document }: { document: ProgramDocument }) {
  const { t } = useTranslation('workouts')
  const location = useLocation()
  const [choosing, setChoosing] = useState(false)
  return (
    <Block
      actions={
        <>
          <Button className="lg:min-w-50" onClick={() => setChoosing(true)}>
            {t('document.chooseDays')}
          </Button>
          <Button asChild variant="secondary">
            <Link
              to={NEW_EDITOR}
              state={{
                ...openedFrom(location),
                handover: { document } satisfies Handover,
              }}
            >
              {t('document.editFirst')}
            </Link>
          </Button>
        </>
      }
    >
      {choosing ? (
        <NewScheduleSheet
          document={document}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </Block>
  )
}

/** The assistant's next version of a program the member trains by. */
function NewVersion({
  document,
  programId,
}: {
  document: ProgramDocument
  programId: string
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const navigate = useNavigate()
  const refresh = useRefreshWorkouts()
  const program = useGetProgram(programId)
  const card = () => void navigate(programAddress(programId), { replace: true })
  const update = useUpdateProgram({
    mutation: {
      onSuccess: () => {
        void refresh()
        card()
      },
    },
  })
  return (
    <Block rows>
      <Row title={s('document.count')} value={s('document.countOver')} />
      <Row title={s('document.streak')} value={s('document.streakOn')} />
      {program.data ? (
        <Row
          title={s('document.days')}
          value={scheduleText(t, i18n.language, program.data.weekdays)}
        />
      ) : null}
      <div className="grid gap-2 py-4">
        {update.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        ) : null}
        <Button
          pending={update.isPending}
          onClick={() =>
            update.mutate({ programId, data: { document, starts_over: true } })
          }
        >
          {s('document.update')}
        </Button>
        <Button variant="ghost" disabled={update.isPending} onClick={card}>
          {s('document.dontUpdate')}
        </Button>
      </div>
    </Block>
  )
}

/** A program with mistakes: each one with its place, and three ways out. */
function Invalid({
  check,
  programId,
}: {
  check: ProgramCheck
  programId?: string
}) {
  const { t } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const location = useLocation()
  const { data, mistakes = [] } = check
  const draft = draftOf(data)
  const more = mistakes.length - SHOWN_MISTAKES
  return (
    <>
      <Block>
        <Lead title={draft.name || t('document.preview')} />
        <ul role="alert" className="grid gap-3 text-destructive">
          {mistakes.slice(0, SHOWN_MISTAKES).map((mistake, index) => (
            <li key={index} className="break-words">
              {mistakeText(t, day, mistake)}
            </li>
          ))}
          {more > 0 ? <li>{t('mistake.more', { count: more })}</li> : null}
        </ul>
        <div className="grid gap-2">
          <CopyButton
            text={mistakesRequest(t, day, mistakes)}
            label={t('document.copyErrors')}
            copied={t('document.copied')}
          />
          <Button asChild variant="secondary">
            <Link
              to={NEW_EDITOR}
              state={{
                ...openedFrom(location),
                handover: { check, programId } satisfies Handover,
              }}
            >
              {t('document.fix')}
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link
              to={programId ? updateAddress(programId) : NEW_BY_ASSISTANT}
              replace
            >
              {t('document.another')}
            </Link>
          </Button>
        </div>
      </Block>
    </>
  )
}
