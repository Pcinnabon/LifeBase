import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LabelColor,
  useCreateWatchlistLabel,
  useDeleteLabel,
  useListWatchlistLabels,
  useUpdateLabel,
  type LabelResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { TickIcon } from '@/components/TickIcon'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { cn } from '@/lib/utils'
import { useOnline } from '@/pwa/online'
import { settingsAddress } from './addresses'
import { useRefreshEntries } from './cache'
import { LABEL_CHOSEN_CLASSES, LABEL_CLASSES } from './entries/colors'
import { ALL_LABELS, LABEL_NAME_MAX_LENGTH } from './limits'
import { ListFrame } from './ListFrame'

/** The watchlist's own labels: any member adds, renames, recolours and deletes them. */
export function LabelsPage() {
  const { t } = useTranslation('watchlist')
  return (
    <ListFrame title={t('labels.title')} back={settingsAddress}>
      {(watchlist) => <Labels watchlist={watchlist} />}
    </ListFrame>
  )
}

function Labels({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation('watchlist')
  const close = useCloseTarget()
  const online = useOnline()
  const labels = useListWatchlistLabels(watchlist.id, ALL_LABELS)
  const refresh = useRefreshEntries()
  const [editing, edit] = useState<LabelResponse | 'new' | null>(null)
  const [deleting, setDeleting] = useState<LabelResponse | null>(null)
  // The window keeps its text while it fades out.
  const [last, setLast] = useState(deleting)
  if (deleting && deleting !== last) setLast(deleting)
  const remove = useDeleteLabel({
    mutation: {
      onSuccess: () => {
        setDeleting(null)
        void refresh()
      },
    },
  })
  const items = labels.data?.items
  return (
    <Page
      title={t('labels.title')}
      section="watchlist"
      back={settingsAddress(watchlist.id)}
      close={close}
    >
      {items?.length ? (
        <Block rows>
          {items.map((label) => (
            <button
              key={label.id}
              type="button"
              disabled={!online}
              aria-haspopup="dialog"
              onClick={() => edit(label)}
              className="flex min-h-16 w-full items-center gap-3 py-3 text-left outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    'inline-block max-w-full truncate rounded-md px-3 py-2 align-middle text-sm/5 font-semibold',
                    LABEL_CLASSES[label.color],
                  )}
                >
                  {label.name}
                </span>
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">
                {t('labels.titles', { count: label.title_count })}
              </span>
              {online ? (
                <ChevronRight aria-hidden="true" className="size-6 shrink-0" />
              ) : null}
            </button>
          ))}
        </Block>
      ) : items ? (
        <Block>
          <p className="text-base/6">{t('labels.text')}</p>
        </Block>
      ) : labels.isError ? (
        <LoadFailed
          error={labels.error}
          onRetry={() => void labels.refetch()}
        />
      ) : (
        <PageLoading count={3} />
      )}
      {items && online ? (
        <Block>
          <Button onClick={() => edit('new')}>{t('labels.add')}</Button>
        </Block>
      ) : null}
      <Dialog open={editing !== null} onOpenChange={() => edit(null)}>
        <DialogContent sheet aria-describedby={undefined}>
          {editing ? (
            <LabelForm
              watchlistId={watchlist.id}
              label={editing === 'new' ? undefined : editing}
              onClose={() => edit(null)}
              onDelete={(label) => {
                edit(null)
                remove.reset()
                setDeleting(label)
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={() => setDeleting(null)}
        title={t('labels.deleteTitle')}
        text={t('labels.deleteText', { count: last?.title_count ?? 0 })}
        confirm={t('labels.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (deleting) remove.mutate({ labelId: deleting.id })
        }}
      />
    </Page>
  )
}

function LabelForm({
  watchlistId,
  label,
  onClose,
  onDelete,
}: {
  watchlistId: string
  label?: LabelResponse
  onClose: () => void
  onDelete: (label: LabelResponse) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const refresh = useRefreshEntries()
  const [name, setName] = useState(label?.name ?? '')
  const [color, setColor] = useState<LabelColor>(label?.color ?? 'red')
  const mutation = {
    onSuccess: () => {
      onClose()
      void refresh()
    },
  }
  const create = useCreateWatchlistLabel({ mutation })
  const update = useUpdateLabel({ mutation })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  const trimmed = name.trim()
  const changed = trimmed !== label?.name || color !== label.color
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!trimmed || pending) return
        if (!label) {
          create.mutate({ watchlistId, data: { name: trimmed, color } })
        } else if (changed) {
          update.mutate({ labelId: label.id, data: { name: trimmed, color } })
        } else onClose()
      }}
    >
      <DialogTitle>{s(label ? 'labels.edit' : 'labels.new')}</DialogTitle>
      <Field
        label={s('labels.name')}
        value={name}
        maxLength={LABEL_NAME_MAX_LENGTH}
        autoComplete="off"
        autoFocus={!label}
        error={error ? errorMessage(t, error) : undefined}
        onChange={(event) => setName(event.target.value)}
      />
      <div
        role="radiogroup"
        aria-label={s('labels.color')}
        className="grid grid-cols-9 gap-1.5"
      >
        {Object.values(LabelColor).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={color === value}
            aria-label={s(`labels.colors.${value}`)}
            onClick={() => setColor(value)}
            className={cn(
              'grid h-11 place-items-center rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
              (color === value ? LABEL_CHOSEN_CLASSES : LABEL_CLASSES)[value],
            )}
          >
            {color === value ? <TickIcon className="size-5" /> : null}
          </button>
        ))}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!trimmed} pending={pending}>
          {t('common.save')}
        </Button>
        {label ? (
          <Button
            type="button"
            variant="destructive"
            onClick={() => onDelete(label)}
          >
            {s('labels.delete')}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
