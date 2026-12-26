import i18n from '@/i18n'

/** Why an answer of an assistant does not fit. */
export interface Failure {
  /** For the member: the reason and what to do. */
  text: string
  /** For the assistant: it corrects itself by this. */
  note?: string
  /** What the member should know about the notes before they send them. */
  aboutNote?: string
}

const words = () => i18n.getFixedT(i18n.language, 'assistant')

/** What every kind of answer can be: not JSON at all, or a broken one. */
export function brokenAnswer(
  {
    problem,
    line,
    near,
  }: { problem?: string | null; line?: number | null; near?: string | null },
  /** The answer breaks off at the thing with this name. */
  cutNear: (name: string) => string,
): string | null {
  const t = words()
  switch (problem) {
    case 'no_json':
      return t('reason.noJson')
    case 'cut':
      return near ? cutNear(near) : t('reason.cut')
    case 'broken':
      return line ? t('reason.brokenLine', { line }) : t('reason.broken')
    default:
      return null
  }
}

/** What to do about a broken answer. */
export const askWhole = (): string => words()('next.whole')

export function noteOf(
  ...parts: (string | false | null | undefined)[]
): string {
  return parts.filter(Boolean).join('\n\n')
}

/** The notes that say only why. */
export function noteAbout(reason: string): string {
  const t = words()
  return noteOf(t('note.unread'), reason, t('note.ask'))
}
