import type { TFunction } from 'i18next'
import type {
  ExpenseBankCheck,
  ExpenseFoundRow,
  ExpenseReceiptsCheck,
  ExpenseStatementCheck,
} from '@/api/generated'
import { moneyText } from './money'

type T = TFunction<'expenses'>

/** Why an answer of an assistant does not fit. */
export interface Failure {
  /** For the member: the reason and what to do. */
  text: string
  /** For the assistant: it corrects itself by this. */
  note?: string
  /** The notes hold the start of the statement. */
  hasFile?: boolean
}

/** What every kind of answer can be: not JSON at all, or a broken one. */
function brokenAnswer(
  t: T,
  {
    problem,
    line,
    near,
  }: { problem?: string | null } & Partial<
    Pick<ExpenseReceiptsCheck, 'line' | 'near'>
  >,
): string | null {
  switch (problem) {
    case 'no_json':
      return t('reason.noJson')
    case 'cut':
      return near ? t('reason.cutNear', { name: near }) : t('reason.cut')
    case 'broken':
      return line ? t('reason.brokenLine', { line }) : t('reason.broken')
    default:
      return null
  }
}

function noteOf(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join('\n\n')
}

const bullets = (lines: string[]) => lines.map((line) => `- ${line}`).join('\n')

/** How far what was read is from the bank's own total, in words. */
export function gapText(
  t: T,
  {
    gap_minor: gap,
    currency = 'KZT',
    lines_total: lines = 0,
  }: Pick<ExpenseBankCheck, 'gap_minor' | 'currency' | 'lines_total'>,
  language: string,
  still = false,
): string {
  if (!gap) return t('reason.lines', { count: lines })
  const sum = moneyText(Math.abs(gap), currency, language)
  if (gap < 0) return t(still ? 'reason.stillMore' : 'reason.more', { sum })
  return t(still ? 'reason.stillMissing' : 'reason.missing', { sum })
}

/** A template of a bank: it is no template, or it does not read the whole statement. */
export function bankFailure(
  t: T,
  check: ExpenseBankCheck,
  language: string,
): Failure | null {
  const { problem, mistakes = [], count = 0, lines_total = 0, seen } = check
  if (!problem && check.whole) return null
  const broken = brokenAnswer(t, check)
  const reason =
    broken ??
    (problem === 'foreign'
      ? t('reason.foreignBank')
      : problem === 'invalid'
        ? t('reason.invalid')
        : problem
          ? t('reason.nothingRead')
          : gapText(t, check, language))
  const money = (minor = 0) =>
    moneyText(minor, check.currency ?? 'KZT', language)
  return {
    text: `${reason} ${t(broken ? 'next.whole' : 'next.template')}`,
    note: noteOf(
      t('note.bank'),
      [
        reason,
        problem ? null : t('note.read', { count }),
        problem
          ? null
          : t('note.sums', {
              spent: money(check.spent_minor),
              received: money(check.received_minor),
            }),
        !problem && check.gap_minor && lines_total > 0
          ? t('reason.lines', { count: lines_total })
          : null,
      ]
        .filter(Boolean)
        .join('\n'),
      bullets(mistakes),
      seen && `${t('note.seen')}\n\`\`\`\n${seen}\n\`\`\``,
      t('note.askBank'),
    ),
    hasFile: Boolean(seen),
  }
}

/** Days and sums only: the names came from the assistant itself. */
const rowText = ({ date, amount_minor, currency, name }: ExpenseFoundRow) =>
  `${date} ${(amount_minor / 100).toFixed(2)} ${currency} ${name}`

/** What an assistant found in a statement that was read in part, and it is not enough. */
export function statementFailure(
  t: T,
  check: ExpenseStatementCheck,
  language: string,
): Failure | null {
  const { problem, mistakes = [], found = [], refused = [], seen } = check
  if (!problem && check.whole) return null
  const broken = brokenAnswer(t, check)
  const reason =
    broken ??
    (problem === 'foreign'
      ? t('reason.foreignStatement')
      : problem === 'invalid'
        ? t('reason.invalid')
        : problem === 'too_many'
          ? t('reason.manyOperations')
          : problem
            ? t('reason.nothingNew')
            : gapText(t, check, language, true))
  return {
    text: `${reason} ${t(broken ? 'next.whole' : problem === 'invalid' ? 'next.template' : 'next.search')}`,
    note: noteOf(
      t('note.statement'),
      [
        reason,
        problem === 'nothing_new' && (check.gap_minor || check.lines_total)
          ? gapText(t, check, language, true)
          : null,
      ]
        .filter(Boolean)
        .join('\n'),
      found.length > 0 && `${t('note.found')}\n${bullets(found.map(rowText))}`,
      refused.length > 0 &&
        `${t('note.refused')}\n${bullets(refused.map(rowText))}`,
      bullets(mistakes),
      seen && `${t('note.seen')}\n\`\`\`\n${seen}\n\`\`\``,
      t('note.askStatement'),
    ),
    hasFile: Boolean(seen),
  }
}

/** An answer without receipts that can be shown. */
export function receiptsFailure(
  t: T,
  check: ExpenseReceiptsCheck,
): Failure | null {
  const { problem } = check
  if (!problem) return null
  const broken = brokenAnswer(t, check)
  const reason =
    broken ??
    (problem === 'foreign'
      ? t('reason.foreignReceipts')
      : problem === 'too_many'
        ? t('reason.manyReceipts')
        : t('reason.noReceipts'))
  return {
    text: `${reason} ${t(broken ? 'next.whole' : problem === 'empty' ? 'next.photos' : 'next.receipts')}`,
    note: noteOf(t('note.receipts'), reason, t('note.askReceipts')),
  }
}
