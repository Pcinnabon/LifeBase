import type { PlanItemCreate } from '@/api/generated'

/** What the form of an item holds. */
export type Values = Required<
  Pick<
    PlanItemCreate,
    | 'title'
    | 'note'
    | 'kind'
    | 'day'
    | 'start'
    | 'duration_min'
    | 'window'
    | 'importance'
    | 'place'
    | 'due_day'
  >
>

export const NEW: Values = {
  title: '',
  note: '',
  kind: 'task',
  day: null,
  start: null,
  duration_min: 30,
  window: 'any',
  importance: 'normal',
  place: 'any',
  due_day: null,
}
