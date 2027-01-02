import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AssistantPermission,
  getListAssistantConnectionsQueryKey,
  useCreateAssistantKey,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { CopyButton } from '@/components/CopyButton'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOnline } from '@/pwa/online'
import { NOTICE, TEXT } from './look'
import { PermissionRows } from './Permissions'
import { areasOf, suggested } from './permissionWords'

const EVERYTHING = Object.values(AssistantPermission)

/**
 * A key for a program that cannot sign in by a link, then the text to copy, once. It stands
 * beside the page and not inside a part of it: the page can show the new assistant while
 * the member has not copied the text yet.
 */
export function NewKeySheet({
  open,
  former,
  onClose,
}: {
  open: boolean
  /** The assistant the new one will take the place of. */
  former: string | undefined
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const close = () => {
    onClose()
    void queryClient.invalidateQueries({
      queryKey: getListAssistantConnectionsQueryKey(),
    })
  }
  return (
    <Dialog open={open} onOpenChange={(isOpen) => (isOpen ? null : close())}>
      <DialogContent sheet aria-describedby={undefined}>
        <NewKey former={former} onClose={close} />
      </DialogContent>
    </Dialog>
  )
}

function NewKey({
  former,
  onClose,
}: {
  former: string | undefined
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const [name, setName] = useState('')
  const { enabled_sections: enabled } = useCurrentUser()
  const areas = areasOf(EVERYTHING, enabled)
  const [allowed, setAllowed] = useState(() => suggested(EVERYTHING, areas))
  const create = useCreateAssistantKey()
  if (create.data) return <ReadyKey text={create.data.text} onClose={onClose} />
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate({
          data: { name: name.trim(), permissions: allowed },
        })
      }}
    >
      <DialogTitle>{s('key.new')}</DialogTitle>
      {former ? (
        <p className={NOTICE}>{s('key.replaces', { name: former })}</p>
      ) : null}
      <Field
        label={s('key.name')}
        hint={s('key.nameHint')}
        value={name}
        maxLength={100}
        onChange={(event) => setName(event.target.value)}
      />
      <PermissionRows
        areas={areas}
        offered={EVERYTHING}
        value={allowed}
        onChange={setAllowed}
      />
      <p className={TEXT}>{s('key.days')}</p>
      {create.error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {s('key.failed')}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          type="submit"
          disabled={!online || !name.trim() || allowed.length === 0}
          pending={create.isPending}
        >
          {s(create.isPending ? 'key.creating' : 'key.create')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ReadyKey({ text, onClose }: { text: string; onClose: () => void }) {
  const { t: s } = useTranslation('assistants')
  const [copying, setCopying] = useState<'copied' | 'failed' | null>(null)
  const isCopied = copying === 'copied'
  return (
    <>
      <DialogTitle>{s('ready.title')}</DialogTitle>
      <DialogDescription>{s('ready.text')}</DialogDescription>
      {/* The text is long, so it shows only when it has to be copied by hand. */}
      {copying === 'failed' ? (
        <>
          <textarea
            readOnly
            aria-label={s('ready.label')}
            value={text}
            onFocus={(event) => event.target.select()}
            className="h-44 w-full resize-none rounded-md bg-muted px-3 py-2.5 text-sm/5"
          />
          <p role="alert" className="text-sm/5 text-destructive">
            {s('copyFailed')}
          </p>
        </>
      ) : null}
      <p className={TEXT}>{s('ready.secret')}</p>
      <DialogFooter>
        <CopyButton
          variant={isCopied ? 'secondary' : 'default'}
          text={text}
          label={s('ready.copy')}
          copied={s('copied')}
          onCopied={() => setCopying('copied')}
          onFailed={() => setCopying('failed')}
        />
        <Button variant={isCopied ? 'default' : 'ghost'} onClick={onClose}>
          {s('ready.done')}
        </Button>
      </DialogFooter>
    </>
  )
}
