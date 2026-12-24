import {
  Archive,
  ChartColumn,
  Download,
  Ellipsis,
  FileClock,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  getFormerDefinition,
  useArchiveProgram,
  useGetProgram,
  useUpdateProgram,
  type ProgramResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowButton, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { downloadText } from '@/lib/download'
import {
  editAddress,
  PROGRAMS,
  statsAddress,
  updateAddress,
} from '../addresses'
import { useRefreshWorkouts } from '../cache'
import {
  dateText,
  downloadProgram,
  programFileName,
  scheduleText,
  todayIn,
} from '../format'
import { ArchivedSheet } from './ArchivedSheet'
import { ScheduleSheet } from './ScheduleSheet'
import { WorkoutsBlock } from './WorkoutsBlock'

/** One program: how far it has gone, what comes next and what can be done with it. */
export function ProgramPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const { programId = '' } = useParams()
  const location = useLocation()
  const program = useGetProgram(programId)
  const [more, setMore] = useState(false)
  const { data } = program
  return (
    <Page
      title={data?.document.name ?? t('sections.workouts.title')}
      section="workouts"
      back={openerOf(location, PROGRAMS)}
      close={useCloseTarget()}
      tools={
        data ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={s('card.more')}
            aria-haspopup="dialog"
            onClick={() => setMore(true)}
          >
            <Ellipsis />
          </Button>
        ) : null
      }
    >
      {data ? (
        <Card program={data} more={more} onMore={setMore} />
      ) : program.isError ? (
        <LoadFailed
          error={program.error}
          onRetry={() => void program.refetch()}
        />
      ) : (
        <PageLoading shape="cards" />
      )}
    </Page>
  )
}

function Card({
  program,
  more,
  onMore,
}: {
  program: ProgramResponse
  more: boolean
  onMore: (open: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const { document, progress, streak, weekdays } = program
  const from = openedFrom(location)
  const archived = program.status === 'archived'
  const days = scheduleText(t, i18n.language, weekdays)
  const over = progress.over && !archived
  const [scheduling, setScheduling] = useState(false)
  return (
    <>
      <Block>
        {progress.total === null ? (
          <Lead title={days} caption={s('document.noEnd')}>
            {streak.best > 0
              ? s('programs.best', { count: streak.best })
              : null}
          </Lead>
        ) : (
          <Lead
            title={s('programs.progress', {
              done: over ? progress.total : progress.done,
              total: progress.total,
            })}
            caption={s(over ? 'card.over' : 'card.done')}
          >
            {over
              ? s('card.overText')
              : archived && program.archived_at
                ? s('card.archived', {
                    date: dateText(
                      program.archived_at.slice(0, 10),
                      i18n.language,
                    ),
                  })
                : days}
          </Lead>
        )}
        {document.description ? (
          <p className="break-words whitespace-pre-line text-muted-foreground">
            {document.description}
          </p>
        ) : null}
        {over ? <Over program={program} /> : null}
      </Block>
      <WorkoutsBlock
        document={document}
        coming={program.coming}
        minutes={program.minutes}
      />
      <Block rows>
        {archived || over ? null : (
          <RowLink
            section="workouts"
            icon={Sparkles}
            title={s('card.update')}
            detail={
              progress.done > 0
                ? s('card.updateText', { count: progress.done })
                : s('card.updateNone')
            }
            to={updateAddress(program.id)}
            state={from}
          />
        )}
        <RowLink
          section="workouts"
          icon={ChartColumn}
          title={s('card.stats')}
          detail={s('card.streak', { ...streak })}
          to={statsAddress(program.id)}
          state={from}
        />
      </Block>
      {archived ? null : (
        <Block
          actions={
            <>
              <Button
                asChild
                variant={over ? 'secondary' : 'default'}
                className="lg:min-w-50"
              >
                <Link to={editAddress(program.id)} state={from}>
                  {s('card.edit')}
                </Link>
              </Button>
              <Button variant="secondary" onClick={() => setScheduling(true)}>
                {s('card.schedule')}
              </Button>
            </>
          }
        />
      )}
      {scheduling ? (
        <ChangeSchedule
          program={program}
          onClose={() => setScheduling(false)}
        />
      ) : null}
      {more && archived ? (
        <ArchivedSheet
          program={{ ...program, name: document.name, workouts: 1 }}
          onClose={() => onMore(false)}
        />
      ) : null}
      {more && !archived ? (
        <MoreSheet program={program} onClose={() => onMore(false)} />
      ) : null}
    </>
  )
}

/** All workouts are done. The program goes round again until its owner decides. */
function Over({ program }: { program: ProgramResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  const refresh = useRefreshWorkouts()
  const [archiving, setArchiving] = useState(false)
  const repeat = useUpdateProgram({
    mutation: { onSuccess: () => refresh() },
  })
  return (
    <div className="grid gap-2 lg:flex lg:flex-wrap">
      {repeat.error ? (
        <p role="alert" className="text-sm text-destructive lg:w-full">
          {errorMessage(t, repeat.error)}
        </p>
      ) : null}
      <Button asChild>
        <Link to={updateAddress(program.id)} state={openedFrom(location)}>
          {s('card.overUpdate')}
        </Link>
      </Button>
      <Button
        variant="secondary"
        pending={repeat.isPending}
        onClick={() =>
          repeat.mutate({ programId: program.id, data: { starts_over: true } })
        }
      >
        {s('card.overRepeat')}
      </Button>
      <Button variant="ghost" onClick={() => setArchiving(true)}>
        {s('card.archive')}
      </Button>
      <ArchiveDialog
        program={program}
        open={archiving}
        onOpenChange={setArchiving}
      />
    </div>
  )
}

/** The days of a program in use change from today on: the days before stay as they
 * were. While nothing is logged the start itself can move. */
function ChangeSchedule({
  program,
  onClose,
}: {
  program: ProgramResponse
  onClose: () => void
}) {
  const { t } = useTranslation('workouts')
  const { timezone } = useCurrentUser()
  const refresh = useRefreshWorkouts()
  const update = useUpdateProgram({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const today = todayIn(timezone)
  const started = program.start_date <= today
  return (
    <ScheduleSheet
      weekdays={program.weekdays}
      start={started ? today : program.start_date}
      earliest={started ? today : undefined}
      startLabel={started ? t('schedule.from') : undefined}
      total={program.progress.total}
      submit={t('schedule.save')}
      saving={update.isPending}
      error={update.error}
      onSave={({ weekdays, start }) =>
        update.mutate({
          programId: program.id,
          data: { weekdays, start_date: start },
        })
      }
      onClose={onClose}
    />
  )
}

/** What is needed rarely: a file of the program and the archive. */
function MoreSheet({
  program,
  onClose,
}: {
  program: ProgramResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const [archiving, setArchiving] = useState(false)
  const [failed, setFailed] = useState<unknown>(null)
  const { name } = program.document
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{name}</DialogTitle>
        <div className="divide-y divide-(--outline-variant)">
          <RowButton
            icon={Download}
            end={null}
            title={s('card.download')}
            detail={s('card.downloadText')}
            onClick={() => {
              downloadProgram(program.document)
              onClose()
            }}
          />
          {program.has_former_phases ? (
            <RowButton
              icon={FileClock}
              end={null}
              title={s('card.former')}
              detail={s('card.formerText')}
              onClick={() => {
                getFormerDefinition(program.id).then((former) => {
                  downloadText(
                    programFileName(name),
                    JSON.stringify(former, null, 2),
                    'application/json',
                  )
                  onClose()
                }, setFailed)
              }}
            />
          ) : null}
          <RowButton
            icon={Archive}
            end={null}
            title={s('card.archive')}
            detail={s('card.archiveText')}
            onClick={() => setArchiving(true)}
          />
        </div>
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, failed)}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
        <ArchiveDialog
          program={program}
          open={archiving}
          onOpenChange={setArchiving}
        />
      </DialogContent>
    </Dialog>
  )
}

function ArchiveDialog({
  program,
  open,
  onOpenChange,
}: {
  program: ProgramResponse
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('workouts')
  const navigate = useNavigate()
  const refresh = useRefreshWorkouts()
  const { name } = program.document
  const archive = useArchiveProgram({
    mutation: {
      onSuccess: () => {
        void refresh()
        showToast({
          text: t('card.archivedNow', { name }),
          section: 'workouts',
        })
        void navigate(PROGRAMS, { replace: true })
      },
    },
  })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('card.archiveTitle', { name })}
      text={t('card.archiveConfirm')}
      confirm={t('card.archive')}
      pending={archive.isPending}
      error={archive.error}
      onConfirm={() => archive.mutate({ programId: program.id })}
    />
  )
}
