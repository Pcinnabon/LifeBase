import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ErrandResponse } from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ErrandRow, type RowContext } from './ErrandRow'
import type { useErrands } from './useErrandData'
import type { useFinish } from './useFinish'

/** Over a block of a list, with a day or a count at the end. */
export function Heading({
  title,
  note,
  late = false,
}: {
  title: string
  note?: ReactNode
  late?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 pt-3 pb-1">
      <h2 className={cn('text-base/5 font-bold', late && 'text-destructive')}>
        {title}
      </h2>
      {note ? (
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
          {note}
        </span>
      ) : null}
    </div>
  )
}

/** The errands of a day, of a label or of any other list. */
export function ErrandBlock({
  title,
  note,
  late = false,
  errands,
  finishing: { finish, reopen, pendingId },
  ...context
}: RowContext & {
  title?: string
  note?: ReactNode
  /** The heading is red: these should be done already. */
  late?: boolean
  errands: ErrandResponse[]
  finishing: ReturnType<typeof useFinish>
}) {
  if (errands.length === 0) return null
  return (
    <Block
      rows
      heading={title ? <Heading title={title} note={note} late={late} /> : null}
    >
      {errands.map((errand) => (
        <ErrandRow
          key={errand.id}
          errand={errand}
          pending={pendingId === errand.id}
          onFinish={finish}
          onReopen={reopen}
          {...context}
        />
      ))}
    </Block>
  )
}

/** The states of a list: loading, not loaded, empty, and a button for what is left. */
export function ListState({
  list: { first, items, left, failed, showMore },
  none,
  children,
}: {
  list: ReturnType<typeof useErrands>
  /** What to say when there is nothing. */
  none: string
  children: ReactNode
}) {
  const { t } = useTranslation('personal')
  if (failed) {
    return (
      <LoadFailed error={failed.error} onRetry={() => void failed.refetch()} />
    )
  }
  if (first.isPending) return <PageLoading shape="rows" />
  return (
    <>
      {items.length > 0 ? (
        children
      ) : (
        <Block>
          <p className="text-muted-foreground">{none}</p>
        </Block>
      )}
      {left > 0 ? (
        <Button
          variant="secondary"
          className="justify-self-center"
          onClick={showMore}
        >
          {t('list.more', { count: left })}
        </Button>
      ) : null}
    </>
  )
}
