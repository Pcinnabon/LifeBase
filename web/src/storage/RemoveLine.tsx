import { useTranslation } from 'react-i18next'
import { useMarkShoppingRow, type ShoppingLineResponse } from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useRefreshStorage } from './useRefreshStorage'

/** Takes a counted or a written row off the list, after a question. */
export function RemoveLine({
  line,
  onClose,
  onRemoved = onClose,
}: {
  line: ShoppingLineResponse
  onClose: () => void
  onRemoved?: () => void
}) {
  const { t } = useTranslation('storage')
  const refresh = useRefreshStorage()
  const remove = useMarkShoppingRow({
    mutation: {
      onSuccess: () => {
        onRemoved()
        return refresh()
      },
    },
  })
  const row = line.item_id ? { item_id: line.item_id } : { row_id: line.row_id }
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={t('shopping.removeTitle', { name: line.name })}
      text={t(line.item_id ? 'shopping.removeItem' : 'shopping.removeText')}
      confirm={t('shopping.removeYes')}
      pending={remove.isPending}
      error={remove.error}
      onConfirm={() => remove.mutate({ data: { ...row, state: 'removed' } })}
    />
  )
}
