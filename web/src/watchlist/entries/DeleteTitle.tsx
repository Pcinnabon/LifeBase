import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteTitle, type TitleResponse } from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { useRefreshEntries } from '../cache'
import type { Voice } from '../voice'

/** The rare action of a title: three dots that ask whether to delete it. */
export function DeleteTitle({
  title,
  voice,
  onDeleted,
}: {
  title: TitleResponse
  voice: Voice
  onDeleted: () => void
}) {
  const { t } = useTranslation('watchlist')
  const online = useOnline()
  const refresh = useRefreshEntries()
  const [asking, setAsking] = useState(false)
  const remove = useDeleteTitle({
    mutation: {
      onSuccess: () => {
        setAsking(false)
        onDeleted()
        showToast({
          section: 'watchlist',
          text: t('card.removed', { title: title.title }),
        })
        void refresh()
      },
    },
  })
  if (!online) return null
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-haspopup="dialog"
        aria-label={t('card.remove')}
        onClick={() => {
          remove.reset()
          setAsking(true)
        }}
      >
        <Ellipsis />
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('card.removeTitle', { title: title.title })}
        text={t(`card.removeText_${voice}`)}
        confirm={t('card.remove')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ titleId: title.id })}
      />
    </>
  )
}
