/** The words for the load of an exercise: a set, all sets in short, the rest. */
import type { TFunction } from 'i18next'
import type { PlanExercise, PlanSet } from '@/api/generated'
import { clockText } from './timer'

type Texts = TFunction<'workouts'>

function range(low: number, high: number): string {
  return low === high ? String(low) : `${low}–${high}`
}

function weightText(
  t: Texts,
  language: string,
  low: number,
  high = low,
): string {
  const numbers = new Intl.NumberFormat(language, { maximumFractionDigits: 2 })
  return t('load.kg', {
    weight: [...new Set([low, high])].map((kg) => numbers.format(kg)).join('–'),
  })
}

/** One set: "12 × 8 kg", "8–12 reps", "00:45", "To failure". */
export function setText(t: Texts, language: string, set: PlanSet): string {
  const kg = set.weight_kg ? weightText(t, language, set.weight_kg) : null
  const parts: string[] = []
  if (set.reps) {
    const text = range(set.reps, set.reps_max ?? set.reps)
    parts.push(
      kg
        ? `${text} × ${kg}`
        : t('load.reps', { count: set.reps_max ?? set.reps, text }),
    )
  } else {
    if (set.duration_seconds) parts.push(clockText(set.duration_seconds))
    if (kg) parts.push(kg)
  }
  if (set.to_failure) parts.unshift(t('load.toFailure'))
  if (set.note) parts.push(set.note)
  return parts.join(' · ')
}

/** All sets in short, beside the name: "3 × 8–12", "2 × 00:45", "2 sets". */
export function doseText(t: Texts, sets: readonly PlanSet[]): string {
  const count = sets.length
  const reps = sets.map((set) => set.reps ?? 0)
  const seconds = sets.map((set) => set.duration_seconds ?? 0)
  if (sets.some((set) => set.to_failure)) return t('load.sets', { count })
  if (Math.min(...reps) > 0) {
    const high = sets.map((set) => set.reps_max ?? set.reps ?? 0)
    return `${count} × ${range(Math.min(...reps), Math.max(...high))}`
  }
  const [low, high] = [Math.min(...seconds), Math.max(...seconds)]
  if (low === 0) return t('load.sets', { count })
  return low === high
    ? `${count} × ${clockText(low)}`
    : `${count} × ${clockText(low)}–${clockText(high)}`
}

/** What holds for every set: "Each side", "Rest 01:30". */
export function conditions(
  t: Texts,
  exercise: Pick<PlanExercise, 'per_side' | 'rest_seconds' | 'sets'>,
): string[] {
  const facts: string[] = []
  if (exercise.per_side) facts.push(t('load.perSide'))
  if (exercise.rest_seconds && exercise.sets.length > 1) {
    facts.push(t('load.rest', { time: clockText(exercise.rest_seconds) }))
  }
  return facts
}

/** An exercise in one line of a list: "3 × 8–12 · 10 kg", or its only set. */
export function lineText(
  t: Texts,
  language: string,
  sets: readonly PlanSet[],
): string {
  if (sets.length === 1) return setText(t, language, sets[0])
  const weights = sets.flatMap((set) => set.weight_kg || [])
  if (weights.length === 0) return doseText(t, sets)
  const kg = weightText(t, language, Math.min(...weights), Math.max(...weights))
  return `${doseText(t, sets)} · ${kg}`
}
