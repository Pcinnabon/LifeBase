/** The mistakes the check found, in words: for the member and for the assistant. */
import type { TFunction } from 'i18next'
import type { ProgramCheck, ProgramMistake } from '@/api/generated'
import { letterOf } from './words'

type Texts = TFunction<'workouts'>

const FIELDS = [
  'name',
  'description',
  'hint',
  'note',
  'format',
  'version',
  'total_workouts',
  'days_per_week',
  'workouts',
  'variants',
  'stages',
  'exercises',
  'sets',
  'count',
  'reps',
  'reps_max',
  'duration_seconds',
  'rest_seconds',
  'weight_kg',
] as const

function fieldText(t: Texts, name: string | null | undefined): string {
  const known = FIELDS.find((field) => field === name)
  return known ? t(`mistake.field.${known}`) : (name ?? '')
}

/** "Upper body, variant A, "Dumbbell press"": as exact as the check knows. */
function placeText(
  t: Texts,
  day: TFunction<'today'>,
  mistake: ProgramMistake,
): string {
  const named = (
    name: string | null | undefined,
    index: number | null | undefined,
    part: 'workout' | 'stage' | 'exercise',
  ) =>
    index == null
      ? null
      : name
        ? part === 'exercise'
          ? t('mistake.named', { name })
          : name
        : t(`mistake.${part}`, { number: index + 1 })
  return [
    named(mistake.workout_name, mistake.workout, 'workout'),
    mistake.variant == null
      ? null
      : t('mistake.variant', { letter: letterOf(day, mistake.variant) }),
    // The exercise says enough: the stage matters only for its own mistakes.
    mistake.exercise == null
      ? named(mistake.stage_name, mistake.stage, 'stage')
      : named(mistake.exercise_name, mistake.exercise, 'exercise'),
  ]
    .filter(Boolean)
    .join(', ')
}

const SECONDS = ['duration_seconds', 'rest_seconds']
const NUMBERS = [
  'reps',
  'reps_max',
  'weight_kg',
  'count',
  'total_workouts',
  'days_per_week',
]

export function mistakeText(
  t: Texts,
  day: TFunction<'today'>,
  mistake: ProgramMistake,
): string {
  const { code, field: name, value, limit } = mistake
  const wanted =
    code !== 'wrong_value' || !name
      ? code
      : SECONDS.includes(name)
        ? 'wrong_seconds'
        : NUMBERS.includes(name)
          ? 'wrong_number'
          : code
  const text = t(`mistake.code.${wanted}`, {
    field: fieldText(t, name),
    value: value ?? '',
    limit: limit ?? '',
  })
  const place = placeText(t, day, mistake)
  const line = place ? t('mistake.line', { place, text }) : text
  return line.charAt(0).toLocaleUpperCase() + line.slice(1)
}

/** Why the text holds no program at all, and what to do. Mistakes inside a program are
 * listed one by one instead (`mistakeText`). */
export function problemText(
  t: Texts,
  { problem, near, line }: ProgramCheck,
): string {
  switch (problem) {
    case 'cut':
      return near ? t('assistant.cutNear', { name: near }) : t('assistant.cut')
    case 'broken':
      return near
        ? t('assistant.brokenNear', { name: near, line })
        : t('assistant.broken', { line })
    case 'foreign':
      return t('assistant.foreign')
    default:
      return t('assistant.no_json')
  }
}

/** The mistakes as a message for the assistant that made the program. */
export function mistakesRequest(
  t: Texts,
  day: TFunction<'today'>,
  mistakes: readonly ProgramMistake[],
): string {
  return [
    t('mistake.request'),
    ...mistakes.map((mistake) => `- ${mistakeText(t, day, mistake)}`),
  ].join('\n')
}
