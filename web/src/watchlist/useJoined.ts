import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getGetCurrentUserQueryKey } from '@/api/generated'
import { showToast } from '@/components/toastStore'
import { useRefreshWatchlists } from './cache'

/** Loads what joining changes, closes the window and says so. */
export function useJoined(name: string, onClose: () => void) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const refresh = useRefreshWatchlists()
  return async () => {
    // Joining enables the watchlist section in the profile.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }),
      refresh(),
    ])
    onClose()
    showToast({ section: 'watchlist', text: t('invite.joined', { name }) })
  }
}
