import { ArrowUpDown, ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useListPrograms, type ProgramSummary } from '@/api/generated'
import { Block, RowButton, RowLink } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { LiftArt } from '@/illustrations/LiftArt'
import { BarAction } from '@/layout/BarAction'
import { openedFrom } from '@/layout/goBack'
import { ORDER, programAddress } from '../addresses'
import { dayMonthText, scheduleText } from '../format'
import { programIcon } from '../icons'
import { useInOrder } from '../programOrder'
import { SectionPage } from '../SectionPage'
import { ArchivedSheet } from './ArchivedSheet'
import { NewActivitySheet } from './NewActivitySheet'
import { isSummaryInTurn } from './words'

/** Enough for any member: the API allows 15 active programs at once. */
const ACTIVE = { status: 'active', limit: 100 } as const
const ARCHIVED = { status: 'archived', limit: 100 } as const

/** Everything the member trains by, and what is over at the end of the same list. */
export function ProgramsPage() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const location = useLocation()
  // The open archive is a part of the address, so Back returns to it.
  const [params, setParams] = useSearchParams()
  const open = params.has('archive')
  const [adding, setAdding] = useState(false)
  const active = useListPrograms(ACTIVE)
  const archive = useListPrograms(ARCHIVED)
  const inOrder = useInOrder()
  const add = (
    <BarAction
      main
      icon={Plus}
      label={s('programs.add')}
      onSelect={() => setAdding(true)}
    />
  )
  if (!active.data) {
    return (
      <SectionPage tab="programs">
        {active.isError ? (
          <LoadFailed
            error={active.error}
            onRetry={() => void active.refetch()}
          />
        ) : (
          <PageLoading shape="rows" />
        )}
      </SectionPage>
    )
  }
  const programs = inOrder(
    active.data.items.map((item) => ({ ...item, program_id: item.id })),
  )
  const archived = archive.data?.items ?? []
  const more = (
    <>
      {programs.length > 1 ? (
        <Button asChild variant="secondary">
          <Link to={ORDER} state={openedFrom(location)}>
            <ArrowUpDown />
            {s('programs.order')}
          </Link>
        </Button>
      ) : null}
      {archived.length > 0 ? (
        <Button
          variant="secondary"
          aria-expanded={open}
          onClick={() =>
            setParams(open ? {} : { archive: '' }, {
              replace: true,
              preventScrollReset: true,
            })
          }
        >
          {s('programs.archive', { count: archive.data?.total ?? 0 })}
          {open ? <ChevronUp /> : <ChevronDown />}
        </Button>
      ) : null}
    </>
  )
  return (
    <SectionPage tab="programs" tools={add}>
      {programs.length === 0 ? (
        <Summary
          art={<LiftArt />}
          title={s('programs.emptyTitle')}
          text={s('programs.emptyText')}
        >
          <Button onClick={() => setAdding(true)}>
            <Plus />
            {s('programs.add')}
          </Button>
        </Summary>
      ) : (
        <Block rows actions={more}>
          {programs.map((program) => (
            <RowLink
              key={program.id}
              section="workouts"
              icon={programIcon(isSummaryInTurn(program))}
              title={program.name}
              detail={[
                scheduleText(t, i18n.language, program.weekdays),
                program.progress.total === null
                  ? null
                  : s('programs.progress', {
                      done: program.progress.done,
                      total: program.progress.total,
                    }),
              ]
                .filter(Boolean)
                .join(' · ')}
              to={programAddress(program.id)}
              state={openedFrom(location)}
            />
          ))}
        </Block>
      )}
      {programs.length === 0 && archived.length > 0 ? (
        <Block actions={more} />
      ) : null}
      {open && archived.length > 0 ? (
        <Block rows>
          {archived.map((program) => (
            <ArchivedRow key={program.id} program={program} />
          ))}
        </Block>
      ) : null}
      {programs.length > 0 ? (
        <button
          type="button"
          className="floating-action"
          aria-haspopup="dialog"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden="true" className="size-5.5" />
          {s('programs.add')}
        </button>
      ) : null}
      <NewActivitySheet open={adding} onOpenChange={setAdding} />
    </SectionPage>
  )
}

function ArchivedRow({ program }: { program: ProgramSummary }) {
  const { t, i18n } = useTranslation('workouts')
  const [open, setOpen] = useState(false)
  const day = program.archived_at?.slice(0, 10)
  return (
    <>
      <RowButton
        section="workouts"
        icon={programIcon(isSummaryInTurn(program))}
        title={program.name}
        detail={
          day
            ? t('programs.until', { date: dayMonthText(day, i18n.language) })
            : undefined
        }
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      {open ? (
        <ArchivedSheet program={program} onClose={() => setOpen(false)} />
      ) : null}
    </>
  )
}
