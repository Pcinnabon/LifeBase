import type { TFunction } from 'i18next'
import type { ExpenseBankCheck } from '@/api/generated'

/** Why the section cannot read by this answer, and what to do. */
export function problemText(
  t: TFunction<'expenses'>,
  { problem, line }: ExpenseBankCheck,
): string {
  switch (problem) {
    case 'cut':
      return t('assistant.cut')
    case 'broken':
      return line ? t('assistant.brokenLine', { line }) : t('assistant.broken')
    case 'foreign':
      return t('banks.foreign')
    case 'invalid':
      return t('banks.invalid')
    case 'nothing_read':
      return t('banks.nothingRead')
    default:
      return t('assistant.noJson')
  }
}

/** A text the assistant corrects its template by: what is wrong, and the start of the
 * file as the section sees it. */
export function noteForAssistant(
  t: TFunction<'expenses'>,
  check: ExpenseBankCheck,
  sums?: string,
): string {
  const { problem, mistakes = [], count = 0, unread = 0, seen } = check
  const found = [
    problem ? problemText(t, check) : t('banks.noteRows', { count }),
    sums,
    unread > 0 ? t('banks.noteUnread', { count: unread }) : null,
    check.totals_match === false ? t('banks.noteTotals') : null,
  ]
  return [
    [t('banks.noteLead'), ...found].filter(Boolean).join('\n'),
    mistakes.map((mistake) => `- ${mistake}`).join('\n'),
    seen ? `${t('banks.noteSeen')}\n\`\`\`\n${seen}\n\`\`\`` : '',
    t('banks.noteAsk'),
  ]
    .filter(Boolean)
    .join('\n\n')
}
