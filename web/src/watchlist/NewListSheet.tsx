import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useCreateWatchlist } from '@/api/generated'
import { ApiError } from '@/api/http'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { listAddress } from './addresses'
import { useWatchlistCache } from './cache'
import { WATCHLIST_NAME_MAX_LENGTH } from './limits'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Before the new watchlist opens. */
  onCreated?: () => void
}

/** Creates a watchlist and opens it. */
export function NewListSheet({ open, onOpenChange, onCreated }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet aria-describedby={undefined}>
        <NewList onClose={() => onOpenChange(false)} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  )
}

function NewList({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated?: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const navigate = useNavigate()
  const cache = useWatchlistCache()
  const [name, setName] = useState('')
  const create = useCreateWatchlist({
    mutation: {
      onSuccess: (created) => {
        cache.store(created)
        onCreated?.()
        onClose()
        void navigate(listAddress(created.id))
      },
    },
  })
  const trimmed = name.trim()
  // Another name does not help here, so only the way out is left.
  const full =
    create.error instanceof ApiError &&
    create.error.code === 'watchlist_limit_reached'
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!trimmed || create.isPending || full) return
    create.mutate({ data: { name: trimmed } })
  }
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <DialogTitle>{s('lists.new')}</DialogTitle>
      <Field
        label={s('lists.name')}
        value={name}
        maxLength={WATCHLIST_NAME_MAX_LENGTH}
        autoComplete="off"
        autoFocus
        readOnly={full}
        error={create.error ? errorMessage(t, create.error) : undefined}
        onChange={(event) => setName(event.target.value)}
      />
      <DialogFooter>
        {full ? null : (
          <Button type="submit" disabled={!trimmed} pending={create.isPending}>
            {s('lists.submit')}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          {full ? t('common.close') : t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
