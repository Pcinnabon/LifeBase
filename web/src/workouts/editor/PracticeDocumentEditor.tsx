import { useTranslation } from 'react-i18next'
import type { Issue } from './draft'
import { Field } from './fields'
import { IssuesContext } from './issues'
import { MAX_PRACTICE_ITEMS, type PracticeDocumentDraft } from './practiceDraft'
import { IssueAt, Section, WarmupList } from './ProgramEditor'

/** A running practice's editor: its name, description, the full and the short list. */
export function PracticeDocumentEditor({
  draft,
  onChange,
  issues,
}: {
  draft: PracticeDocumentDraft
  onChange: (draft: PracticeDocumentDraft) => void
  issues: Issue[]
}) {
  const { t } = useTranslation()
  const labels = {
    item: t('workouts.editor.itemName'),
    numbered: (number: number) => t('workouts.editor.itemNumber', { number }),
    add: t('workouts.editor.addItem'),
  }
  return (
    <IssuesContext value={issues}>
      <div className="space-y-8">
        <div className="space-y-3">
          <Field
            path="name"
            label={t('workouts.editor.practiceName')}
            maxLength={100}
            value={draft.name}
            onChange={(name) => onChange({ ...draft, name })}
          />
          <Field
            path="description"
            label={t('workouts.editor.description')}
            maxLength={4000}
            multiline
            value={draft.description}
            onChange={(description) => onChange({ ...draft, description })}
          />
        </div>
        <Section
          title={t('workouts.editor.fullItems')}
          text={t('workouts.editor.fullItemsText')}
        >
          <IssueAt path="items" />
          <WarmupList
            path="items"
            items={draft.items}
            labels={labels}
            max={MAX_PRACTICE_ITEMS}
            onChange={(items) => onChange({ ...draft, items })}
          />
        </Section>
        <Section
          title={t('workouts.editor.shortItems')}
          text={t('workouts.editor.shortItemsText')}
        >
          <WarmupList
            path="short_items"
            items={draft.shortItems}
            labels={labels}
            max={MAX_PRACTICE_ITEMS}
            onChange={(shortItems) => onChange({ ...draft, shortItems })}
          />
        </Section>
      </div>
    </IssuesContext>
  )
}
