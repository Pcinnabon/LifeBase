import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { StoredDraft } from './storage'

/** Offers to go on with an unsaved draft left in this browser, or to start over. */
export function DraftOffer({
  stored,
  onContinue,
  onDiscard,
}: {
  stored: StoredDraft
  onContinue: () => void
  onDiscard: () => void
}) {
  const { t, i18n } = useTranslation()
  const when = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(stored.savedAt))
  return (
    <div role="status" className="space-y-3 rounded-lg border p-4">
      <p className="font-medium">{t('workouts.editor.draftTitle')}</p>
      <p className="text-sm text-muted-foreground">
        {t('workouts.editor.draftText', {
          name: stored.draft.name.trim() || t('workouts.editor.untitled'),
          when,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onContinue}>
          {t('workouts.editor.draftContinue')}
        </Button>
        <Button variant="secondary" onClick={onDiscard}>
          {t('workouts.editor.draftDiscard')}
        </Button>
      </div>
    </div>
  )
}
