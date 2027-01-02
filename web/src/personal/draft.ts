import type {
  ErrandCreate,
  ErrandDetails,
  ErrandImportance,
  ErrandRepeat,
  ErrandTemplateContent,
  ErrandUpdate,
} from '@/api/generated'

export interface DraftStep {
  /** Of a step the errand has already. */
  id?: string
  /** For the list on the screen. */
  key: string
  text: string
}

/** An errand as it stands in the form: what is not filled in is an empty text. */
export interface Draft {
  title: string
  notes: string
  importance: ErrandImportance
  date: string
  time: string
  /** Until what time it lasts; midnight is "00:00". */
  end: string
  /** Only takes up these hours: nothing to mark. */
  busy: boolean
  deadline: boolean
  /** A friend who does it; null: the member. */
  personId: string | null
  labelIds: string[]
  steps: DraftStep[]
  repeat: ErrandRepeat | null
}

/** What a window over the errand changes. */
export type DraftChange = Partial<Draft> & {
  /** In a series: for the next ones too. */
  forSeries?: boolean
}

export const MAX_STEPS = 50
export const MAX_LABELS = 10

let steps = 0
export function newStep(text = '', id?: string): DraftStep {
  steps += 1
  return { id, key: id ?? `new-${steps}`, text }
}

export const EMPTY: Draft = {
  title: '',
  notes: '',
  importance: 'normal',
  date: '',
  time: '',
  end: '',
  busy: false,
  deadline: false,
  personId: null,
  labelIds: [],
  steps: [],
  repeat: null,
}

export function draftOf(errand: ErrandDetails): Draft {
  return {
    title: errand.title,
    notes: errand.notes,
    importance: errand.importance,
    date: errand.date ?? '',
    time: errand.time ?? '',
    end: errand.end ?? '',
    busy: errand.busy,
    deadline: errand.deadline,
    personId: errand.person?.id ?? null,
    labelIds: errand.labels.map(({ id }) => id),
    steps: errand.steps.map(({ id, text }) => newStep(text, id)),
    repeat: errand.repeat,
  }
}

/** A template, or an errand an assistant has written. */
export function draftFrom(
  content: ErrandTemplateContent & Partial<ErrandCreate>,
): Draft {
  return {
    ...EMPTY,
    title: content.title,
    notes: content.notes ?? '',
    importance: content.importance ?? 'normal',
    date: content.date ?? '',
    time: content.time ?? '',
    end: content.end ?? '',
    busy: content.busy ?? false,
    deadline: content.deadline ?? false,
    personId: content.person_id ?? null,
    labelIds: content.label_ids ?? [],
    steps: (content.steps ?? []).map((text) => newStep(text)),
    repeat: content.repeat ?? null,
  }
}

const texts = (draft: Draft) =>
  draft.steps.map(({ text }) => text.trim()).filter((text) => text !== '')

/** The only thing an errand cannot be saved without. */
export const isReady = (draft: Draft) => draft.title.trim() !== ''

/** It lasts from one time until another. "By six" has no end of its own. */
export const lasts = ({ time, end, deadline }: Draft) =>
  time !== '' && end !== '' && !deadline

export function contentOf(draft: Draft): ErrandTemplateContent {
  return {
    title: draft.title.trim(),
    notes: draft.notes.trim(),
    importance: draft.importance,
    time: draft.time || null,
    end: lasts(draft) ? draft.end : null,
    busy: lasts(draft) && draft.busy,
    deadline: draft.deadline,
    label_ids: draft.labelIds,
    steps: texts(draft),
    repeat: draft.repeat,
  }
}

export function createOf(draft: Draft): ErrandCreate {
  const dated = !!draft.date || !!draft.repeat
  return {
    ...contentOf(
      dated ? draft : { ...draft, time: '', end: '', deadline: false },
    ),
    date: draft.date || null,
    person_id: draft.personId,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Only what differs, so two people who edit a shared errand do not undo each other. */
export function updateOf(before: Draft, after: Draft): ErrandUpdate {
  const old = createOf(before)
  const next = createOf(after)
  const update: ErrandUpdate = {}
  if (old.title !== next.title) update.title = next.title
  if (old.notes !== next.notes) update.notes = next.notes
  if (old.importance !== next.importance) update.importance = next.importance
  if (old.date !== next.date) update.date = next.date
  if (old.time !== next.time || old.end !== next.end) {
    // Both: a new time alone keeps the length.
    update.time = next.time
    update.end = next.end
  }
  if (old.busy !== next.busy) update.busy = next.busy
  if (old.deadline !== next.deadline) update.deadline = next.deadline
  if (old.person_id !== next.person_id) update.person_id = next.person_id
  if (!same(old.label_ids, next.label_ids)) update.label_ids = next.label_ids
  const lines = (draft: Draft) =>
    draft.steps
      .filter(({ text }) => text.trim() !== '')
      .map(({ id = null, text }) => ({ id, text: text.trim() }))
  if (!same(lines(before), lines(after))) update.steps = lines(after)
  if (!same(old.repeat, next.repeat)) update.repeat = next.repeat
  return update
}
