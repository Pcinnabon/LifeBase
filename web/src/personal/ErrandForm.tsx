import { LayoutTemplate, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Block, RowButton } from '@/components/Block'
import { Field } from '@/components/Field'
import { NoteField } from '@/components/NoteField'
import { draftFrom, newStep, type Draft } from './draft'
import { ErrandRows } from './ErrandRows'
import { LabelView, NEW_LABEL } from './LabelView'
import { REPEAT, RepeatView } from './RepeatView'
import { InnerPage } from './SectionPage'
import { StepsEditor } from './StepsEditor'
import { TEMPLATES, TemplatesView } from './TemplatesView'
import { useSheet } from './useSheet'
import { useView } from './useView'

const TITLE_MAX = 200
const NOTES_MAX = 2000

/** The name and the note of an errand. */
export function TitleFields({
  draft,
  checked,
  focused = false,
  onChange,
}: {
  draft: Draft
  /** The member tried to save: what is wrong shows. */
  checked: boolean
  focused?: boolean
  onChange: (change: Partial<Draft>) => void
}) {
  const { t } = useTranslation('personal')
  return (
    <Block>
      <Field
        label={t('fields.title')}
        placeholder={t('fields.example')}
        value={draft.title}
        maxLength={TITLE_MAX}
        autoComplete="off"
        autoFocus={focused}
        error={checked && !draft.title.trim() ? t('fields.noTitle') : undefined}
        onChange={({ target }) => onChange({ title: target.value })}
      />
      <NoteField
        label={t('fields.notes')}
        placeholder={t('fields.addNotes')}
        value={draft.notes}
        maxLength={NOTES_MAX}
        onChange={({ target }) => onChange({ notes: target.value })}
      />
    </Block>
  )
}

/**
 * An errand that is not saved yet: a page with its fields, and the screens that open from
 * it. Only the name is needed.
 */
export function ErrandForm({
  id,
  title,
  back,
  tools,
  draft,
  today,
  checked,
  templates = false,
  onChange,
  onSubmit,
  children,
}: {
  /** Of the form, for the tick in the bar. */
  id: string
  title: string
  back: string
  tools?: ReactNode
  draft: Draft
  today: string
  checked: boolean
  /** Offers to fill the form from a template. */
  templates?: boolean
  onChange: (change: Partial<Draft>) => void
  onSubmit: () => void
  /** Under the fields: what went wrong. */
  children?: ReactNode
}) {
  const { t } = useTranslation('personal')
  const view = useView()
  const sheet = useSheet()
  const [listing, setListing] = useState(false)
  if (view.view === REPEAT) {
    return (
      <RepeatView
        repeat={draft.repeat}
        day={draft.date || today}
        back={view.base}
        onChange={(repeat) =>
          // A series starts on a day.
          onChange({ repeat, date: draft.date || (repeat ? today : '') })
        }
      />
    )
  }
  if (view.view === NEW_LABEL) {
    return (
      <LabelView
        onSaved={(label) =>
          onChange({ labelIds: [...draft.labelIds, label.id] })
        }
      />
    )
  }
  if (view.view === TEMPLATES) {
    return (
      <TemplatesView
        back={view.base}
        onTake={({ content }) => {
          // The day the member has chosen already stays.
          onChange({ ...draftFrom(content), date: draft.date })
          view.close()
        }}
      />
    )
  }
  const showsSteps = listing || draft.steps.length > 0
  return (
    <InnerPage title={title} back={back} tools={tools}>
      {children}
      <form
        id={id}
        noValidate
        className="contents"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <TitleFields
          focused={!draft.title}
          draft={draft}
          checked={checked}
          onChange={onChange}
        />
      </form>
      <ErrandRows
        draft={draft}
        today={today}
        sheet={sheet}
        view={view}
        onChange={onChange}
      />
      {showsSteps ? (
        <StepsEditor
          steps={draft.steps}
          onChange={(steps) => onChange({ steps })}
        />
      ) : null}
      {showsSteps && !templates ? null : (
        <Block rows>
          {showsSteps ? null : (
            <RowButton
              plain
              icon={Plus}
              end={null}
              title={t('steps.title')}
              onClick={() => {
                setListing(true)
                onChange({ steps: [newStep()] })
              }}
            />
          )}
          {templates ? (
            <RowButton
              plain
              icon={LayoutTemplate}
              title={t('templates.use')}
              onClick={() => view.open(TEMPLATES)}
            />
          ) : null}
        </Block>
      )}
    </InnerPage>
  )
}
