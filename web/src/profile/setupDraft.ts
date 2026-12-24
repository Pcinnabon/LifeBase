/**
 * The unfinished first run kept in the browser (localStorage), so a closed tab or a lost
 * connection does not lose the answers. The language and the theme are remembered on
 * their own. The draft never leaves the device and goes with the sign-out.
 */
import { Section } from '@/api/generated'

const KEY = 'lifebase:setup-draft'
/** The stored form's version: a later change of its shape starts over. */
const VERSION = 1

export interface SetupDraft {
  step: number
  name: string
  username: string
  sections: Section[]
}

export function loadSetupDraft(userId: string): SetupDraft | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof data !== 'object' || data === null) return null
    const { version, user, step, name, username, sections } = data as Partial<
      Record<string, unknown>
    >
    if (
      version !== VERSION ||
      user !== userId ||
      typeof step !== 'number' ||
      typeof name !== 'string' ||
      typeof username !== 'string' ||
      !Array.isArray(sections)
    ) {
      return null
    }
    return {
      step: Math.min(Math.max(Math.trunc(step), 0), 2),
      name,
      username,
      sections: Object.values(Section).filter((id) => sections.includes(id)),
    }
  } catch {
    return null
  }
}

export function saveSetupDraft(userId: string, draft: SetupDraft): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: VERSION, user: userId, ...draft }),
    )
  } catch {
    // Storage full or switched off: the first run still works, only without a draft.
  }
}

export function clearSetupDraft(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
