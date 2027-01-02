import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AssistantPermission,
  getListAssistantConnectionsQueryKey,
  useUpdateAssistantConnection,
  type AssistantConnectionResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOnline } from '@/pwa/online'
import { TEXT } from './look'
import { PermissionRows } from './Permissions'
import { areasOf } from './permissionWords'

const EVERYTHING = Object.values(AssistantPermission)

/** What a connected assistant may do, changed without connecting it again. */
export function PermissionsSheet({
  open,
  connection,
  onClose,
}: {
  open: boolean
  connection: AssistantConnectionResponse
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => (isOpen ? null : onClose())}>
      <DialogContent sheet aria-describedby={undefined}>
        <Change connection={connection} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function Change({
  connection,
  onClose,
}: {
  connection: AssistantConnectionResponse
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const queryClient = useQueryClient()
  const { enabled_sections: enabled } = useCurrentUser()
  const [value, setValue] = useState(connection.permissions)
  const update = useUpdateAssistantConnection()
  const areas = areasOf(EVERYTHING, enabled, connection.permissions)
  const save = () =>
    update.mutate(
      { connectionId: connection.id, data: { permissions: value } },
      {
        onSuccess: () => {
          showToast({ text: s('may.saved') })
          onClose()
          void queryClient.invalidateQueries({
            queryKey: getListAssistantConnectionsQueryKey(),
          })
        },
      },
    )
  return (
    <>
      <DialogTitle>{s('may.title')}</DialogTitle>
      <PermissionRows
        areas={areas}
        offered={EVERYTHING}
        value={value}
        onChange={setValue}
      />
      <p className={TEXT}>{s(value.length > 0 ? 'may.now' : 'may.none')}</p>
      {update.error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {s('may.notSaved')}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          disabled={!online || value.length === 0}
          pending={update.isPending}
          onClick={save}
        >
          {s(update.isPending ? 'may.saving' : 'may.save')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </>
  )
}
