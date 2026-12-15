/**
 * A running practice's document as the editor holds it: the full and the short version
 * as two lists, since a short version may have items of its own (docs/practice-format.md).
 */
import type { PracticeDefinition } from '@/api/generated'
import {
  Collector,
  collectWarmup,
  list,
  record,
  text,
  warmupDraft,
  type Issue,
  type WarmupDraft,
} from './draft'

export interface PracticeDocumentDraft {
  name: string
  description: string
  items: WarmupDraft[]
  shortItems: WarmupDraft[]
}

/** As many items as the API takes in each version. */
export const MAX_PRACTICE_ITEMS = 40

export function practiceDraftFrom(definition: unknown): PracticeDocumentDraft {
  const practice = record(definition)
  return {
    name: text(practice.name),
    description: text(practice.description),
    items: list(practice.items).map(warmupDraft),
    shortItems: list(practice.short_items).map(warmupDraft),
  }
}

/** The document the draft makes, or null with the problems that keep it from being one. */
export function practiceFromDraft(draft: PracticeDocumentDraft): {
  definition: PracticeDefinition | null
  issues: Issue[]
} {
  const c = new Collector()
  if (draft.items.length === 0) {
    c.add('items', 'noItems')
  }
  const definition: PracticeDefinition = {
    format: 'lifebase.practice',
    version: 1,
    name: c.text('name', draft.name, true),
    description: c.text('description', draft.description),
    items: collectWarmup(c, 'items', draft.items),
    short_items: collectWarmup(c, 'short_items', draft.shortItems),
  }
  return {
    definition: c.issues.length === 0 ? definition : null,
    issues: c.issues,
  }
}
