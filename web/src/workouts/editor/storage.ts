/**
 * Unsaved program drafts kept in the browser (localStorage), so a closed tab or a lost
 * connection does not lose an edit. One draft per member and target ("new" or a
 * program's ID); the key names the member, so another account on the same device never
 * sees it. Drafts never leave the device.
 */
import type { ProgramDraft } from './draft'

const PREFIX = 'lifebase:program-draft'
/** The stored form's version: a later change of the draft's shape starts over. */
const VERSION = 1

export interface StoredDraft {
  draft: ProgramDraft
  /** When it was last changed, as an ISO time. */
  savedAt: string
}

export function draftKey(userId: string, target: string): string {
  return `${PREFIX}:${userId}:${target}`
}

export function loadDraft(key: string): StoredDraft | null {
  let data: unknown
  try {
    data = JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
  if (
    typeof data !== 'object' ||
    data === null ||
    !('version' in data) ||
    data.version !== VERSION ||
    !('savedAt' in data) ||
    typeof data.savedAt !== 'string' ||
    !('draft' in data) ||
    typeof data.draft !== 'object' ||
    data.draft === null ||
    !('dayTypes' in data.draft) ||
    !Array.isArray(data.draft.dayTypes)
  ) {
    return null
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written by saveDraft in this version's shape
  return { draft: data.draft as ProgramDraft, savedAt: data.savedAt }
}

export function saveDraft(key: string, draft: ProgramDraft): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: VERSION,
        savedAt: new Date().toISOString(),
        draft,
      }),
    )
  } catch {
    // Storage full or switched off: the edit still works, only without a draft.
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}

/** Removes every member's program drafts from this device (sign-out, end of session). */
export function removeAllDrafts(storage: Storage | undefined): void {
  if (!storage) return
  try {
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key?.startsWith(`${PREFIX}:`)) keys.push(key)
    }
    for (const key of keys) storage.removeItem(key)
  } catch {
    // Storage switched off: there are no drafts.
  }
}
