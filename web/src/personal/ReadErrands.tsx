import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  useCreateErrands,
  type ErrandDraft,
  type ErrandsAdded,
  type ErrandsCheck,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton } from '@/components/Block'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { openedFrom, useLeaveTo } from '@/layout/goBack'
import { useFriends } from '@/profile/useFriends'
import { useOnline } from '@/pwa/online'
import { todayIn } from '@/workouts/format'
import { ASSISTANT, SETTINGS } from './addresses'
import { createOf, draftFrom, isReady, type Draft } from './draft'
import { ErrandForm } from './ErrandForm'
import { ErrandTitle } from './ErrandRow'
import { InnerPage } from './SectionPage'
import { useLabels } from './useErrandData'
import { useRefreshErrands } from './useRefreshErrands'
import { repeatText, whenText } from './words'

const FORM = 'errand'

interface Read extends Pick<ErrandDraft, 'problems' | 'unknown_labels'> {
  draft: Draft
  /** It goes into the section. */
  taken: boolean
}

/** What an assistant has written, to look through before it is added. */
export function ReadErrands({
  check,
  onAdded,
  onBack,
}: {
  check: ErrandsCheck
  onAdded: (result: ErrandsAdded) => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const today = todayIn(useCurrentUser().timezone)
  const refresh = useRefreshErrands()
  const [reads, setReads] = useState<Read[]>(() =>
    check.errands.map(({ errand, ...rest }) => ({
      ...rest,
      draft: draftFrom(errand),
      taken: true,
    })),
  )
  // The errand that is looked at has an address, so Back returns to the list.
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const leave = useLeaveTo()
  const open = Number(params.get('errand') ?? -1)
  const save = useCreateErrands({
    mutation: {
      onSuccess: (result) => {
        onAdded(result)
        return refresh()
      },
    },
  })
  const change = (index: number, read: Partial<Read>) =>
    setReads((all) =>
      all.map((one, at) => (at === index ? { ...one, ...read } : one)),
    )
  const taken = reads.filter((one) => one.taken)
  const wrong = taken.some(({ draft }) => !isReady(draft))
  const canSave = taken.length > 0 && !wrong
  const submit = () =>
    save.mutateAsync({
      data: { errands: taken.map(({ draft }) => createOf(draft)) },
    })
  const opened = reads[open]
  if (opened) {
    return (
      <ErrandForm
        key={open}
        id={FORM}
        title={s('errand.edit')}
        back={ASSISTANT}
        draft={opened.draft}
        today={today}
        checked
        onChange={(next) =>
          // Looked at by the member: what could not be read is settled.
          change(open, {
            draft: { ...opened.draft, ...next },
            taken: true,
            problems: [],
          })
        }
        onSubmit={() => leave(ASSISTANT)}
      />
    )
  }
  return (
    <InnerPage title={s('assistant.title')} back={SETTINGS}>
      <Block
        rows
        title={s('assistant.found', { count: reads.length })}
        actions={
          <>
            {wrong ? (
              <p role="alert" className="w-full text-sm text-destructive">
                {s('assistant.fix')}
              </p>
            ) : null}
            {save.error ? (
              <p role="alert" className="w-full text-sm text-destructive">
                {errorMessage(t, save.error)}
              </p>
            ) : null}
            <Button
              disabled={!online || !canSave}
              pending={save.isPending}
              onClick={() => void submit().catch(() => undefined)}
            >
              {taken.length > 0
                ? s('assistant.save', { count: taken.length })
                : s('assistant.saveNone')}
            </Button>
            <Button variant="ghost" disabled={save.isPending} onClick={onBack}>
              {s('assistant.other')}
            </Button>
          </>
        }
      >
        {reads.map((read, index) => (
          <ReadRow
            key={index}
            read={read}
            today={today}
            onTake={(value) => change(index, { taken: value })}
            onOpen={() =>
              void navigate(`${ASSISTANT}?errand=${index}`, {
                state: openedFrom(location),
              })
            }
          />
        ))}
      </Block>
      <LeaveGuard
        changed={!save.isSuccess}
        text={s('assistant.unsaved')}
        canSave={online && canSave}
        onSave={submit}
      />
    </InnerPage>
  )
}

function ReadRow({
  read: { draft, taken, problems, unknown_labels: unknown },
  today,
  onTake,
  onOpen,
}: {
  read: Read
  today: string
  onTake: (taken: boolean) => void
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation('personal')
  const { language } = i18n
  const { items = [] } = useLabels()
  const { friends } = useFriends()
  const labels = items
    .filter(({ id }) => draft.labelIds.includes(id))
    .map(({ name }) => name)
    .join(', ')
  const friend = friends.find(({ id }) => id === draft.personId)
  const notes = [
    ...problems.map((problem) => t(`assistant.problem.${problem}`)),
    unknown.length > 0
      ? t('assistant.unknownLabels', { names: unknown.join(', ') })
      : null,
  ].filter(Boolean)
  return (
    <div className="flex items-center gap-4">
      <Checkbox
        aria-label={t('assistant.take', { title: draft.title })}
        checked={taken}
        onCheckedChange={(value) => onTake(value === true)}
      />
      <RowButton
        onClick={onOpen}
        title={<ErrandTitle errand={{ ...draft, status: 'open' }} />}
        detail={
          <>
            {[
              labels,
              friend ? t('who.accepted', { name: friend.display_name }) : null,
              whenText(
                {
                  date: draft.date || null,
                  time: draft.time || null,
                  end: draft.end || null,
                  deadline: draft.deadline,
                },
                today,
                language,
                t,
              ),
              draft.repeat ? repeatText(draft.repeat, language, t) : null,
              draft.steps.length > 0
                ? t('row.steps', { count: draft.steps.length })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            {notes.map((note) => (
              <span key={note} className="block text-destructive">
                {note}
              </span>
            ))}
          </>
        }
      />
    </div>
  )
}
