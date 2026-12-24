import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { useListProgramSamples, type ProgramDocument } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { NEW_PREVIEW, PROGRAMS } from '../addresses'
import { programIcon } from '../icons'
import type { Handover } from './handover'
import { lengthText, takesTurns } from './words'

/** "3 days a week · 12 workouts", "Every day · No end". */
function useSampleText() {
  const { t } = useTranslation('workouts')
  return ({ days_per_week: days, total_workouts: total }: ProgramDocument) =>
    [
      days === 7
        ? t('document.everyDay')
        : days
          ? t('document.perWeek', { count: days })
          : null,
      lengthText(t, total),
    ]
      .filter(Boolean)
      .join(' · ')
}

/** The ready activities as rows; `linkOf` says where a chosen one leads. */
export function SampleRows({
  heading,
  linkOf,
}: {
  /** Above the rows, and already there while they load. */
  heading?: ReactNode
  linkOf: (document: ProgramDocument) => { to: string; state: unknown }
}) {
  const samples = useListProgramSamples()
  const text = useSampleText()
  if (!samples.data) {
    return (
      <>
        {heading ? <Block>{heading}</Block> : null}
        {samples.isError ? (
          <LoadFailed
            error={samples.error}
            onRetry={() => void samples.refetch()}
          />
        ) : (
          <PageLoading shape="rows" />
        )}
      </>
    )
  }
  return (
    <Block rows heading={heading}>
      {samples.data.map(({ code, document }) => (
        <RowLink
          key={code}
          section="workouts"
          icon={programIcon(takesTurns(document))}
          title={document.name}
          detail={text(document)}
          {...linkOf(document)}
        />
      ))}
    </Block>
  )
}

export function SamplesPage() {
  const { t } = useTranslation('workouts')
  const location = useLocation()
  return (
    <Page
      title={t('add.samples')}
      section="workouts"
      back={PROGRAMS}
      close={useCloseTarget()}
    >
      <SampleRows
        linkOf={(document) => ({
          to: NEW_PREVIEW,
          state: {
            ...openedFrom(location),
            handover: { document } satisfies Handover,
          },
        })}
      />
    </Page>
  )
}
