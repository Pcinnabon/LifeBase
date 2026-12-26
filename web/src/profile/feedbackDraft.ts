/**
 * A message that could not be sent today (the daily limit), kept in the browser
 * (localStorage) until it is sent or emptied. Only its words: photos are too big. It
 * never leaves the device by itself and goes with the sign-out.
 */
import { FeedbackKind } from '@/api/generated'

const KEY = 'lifebase:feedback-draft'
/** The stored form's version: a later change of its shape starts over. */
const VERSION = 1

export interface FeedbackDraft {
  kind: FeedbackKind
  text: string
}

export function loadFeedbackDraft(userId: string): FeedbackDraft | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof data !== 'object' || data === null) return null
    const { version, user, kind, text } = data as Partial<
      Record<string, unknown>
    >
    const known = Object.values(FeedbackKind).find((one) => one === kind)
    if (version !== VERSION || user !== userId || !known) return null
    return typeof text === 'string' ? { kind: known, text } : null
  } catch {
    return null
  }
}

export function saveFeedbackDraft(userId: string, draft: FeedbackDraft): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: VERSION, user: userId, ...draft }),
    )
  } catch {
    // Storage full or switched off: the message lives only as long as the page.
  }
}

export function clearFeedbackDraft(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}
