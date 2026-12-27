import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ExpenseImportResponse, LineProblem } from '@/api/generated'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { StatementArt } from '@/illustrations/StatementArt'
import { useOnline } from '@/pwa/online'
import { todayIn } from '@/workouts/format'
import { ADD_BY_HAND, monthAddress, OVERVIEW, QUESTIONS } from './addresses'
import { moneyText, monthName } from './money'
import { aboutText } from './statementText'

/** Lines shown at once; the rest is behind "4 more". */
const FIRST = 3

/** What came of a statement: a page of its own instead of the upload. */
export function UploadResult({
  result,
  asIs,
  onMore,
}: {
  result: ExpenseImportResponse
  /** Something is missing in it, and the member knows. */
  asIs: boolean
  /** Another statement; without it the page has no way back to the upload. */
  onMore?: () => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const { added, repeated, to_review: asked, gap_minor: gap, last } = result
  const month = last?.slice(0, 7)
  const about = aboutText(result, i18n.language)
  const toMonth = month
    ? t('result.toMonth', {
        month: monthName(month, todayIn(null), i18n.language),
      })
    : t('questions.toOverview')
  const overview = month ? monthAddress(month) : OVERVIEW
  if (added === 0) {
    return (
      <Summary
        art={<StatementArt />}
        title={t('result.nothingNew')}
        caption={about}
        text={t('result.nothingNewText')}
      >
        <Button asChild>
          <Link to={overview}>{toMonth}</Link>
        </Button>
        {onMore ? (
          <Button variant="secondary" onClick={onMore}>
            {t('failed.otherFile')}
          </Button>
        ) : null}
      </Summary>
    )
  }
  const sorted = added - asked
  const text = asIs
    ? [t('result.asIsText')]
    : [
        repeated > 0
          ? t('result.addedAndRepeated', { count: added, repeated })
          : gap === 0
            ? t('result.addedAndMatch', { count: added })
            : t('result.added', { count: added }),
        repeated > 0 && gap === 0 ? t('result.match') : null,
        asked === 0
          ? t('result.allSorted')
          : sorted > 0
            ? t('result.someSorted', { sorted })
            : t('result.noneSorted'),
      ]
  return (
    <Summary
      art={<StatementArt />}
      title={t(asIs ? 'result.asIs' : 'result.title')}
      caption={about}
      text={text.filter(Boolean).join(' ')}
    >
      {asked > 0 ? (
        <Button asChild>
          <Link to={QUESTIONS}>
            {t('questions.answerSome', { count: result.questions })}
          </Link>
        </Button>
      ) : null}
      {asIs && asked > 0 ? (
        <Button asChild variant="secondary">
          <Link to={ADD_BY_HAND}>{t('result.byHand')}</Link>
        </Button>
      ) : null}
      <Button
        asChild
        variant={asked === 0 ? 'default' : asIs ? 'ghost' : 'secondary'}
      >
        <Link to={overview}>
          {asked > 0 ? t('questions.laterToOverview') : toMonth}
        </Link>
      </Button>
      {asked > 0 ? null : asIs ? (
        <Button asChild variant="secondary">
          <Link to={ADD_BY_HAND}>{t('result.byHand')}</Link>
        </Button>
      ) : onMore ? (
        <Button variant="secondary" onClick={onMore}>
          {t('result.more')}
        </Button>
      ) : null}
    </Summary>
  )
}

const REASONS = {
  misprinted: 'line.misprinted',
  no_sum: 'line.no_sum',
  no_date: 'line.no_date',
  lacking: 'line.lacking',
} as const satisfies Record<LineProblem, string>

/** Nothing is stored yet: the bank's total or some lines say that not all was read. One
 * page for every reason and every bank. The lines are shown here once and kept nowhere. */
export function PartlyRead({
  result,
  pending,
  error,
  onFix,
  onAdd,
  onLeave,
  other,
}: {
  result: ExpenseImportResponse
  pending: boolean
  error: unknown
  onFix: () => void
  onAdd: () => void
  onLeave: () => void
  /** Another way to find what is missing. */
  other?: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const online = useOnline()
  const [all, setAll] = useState(false)
  const { gap_minor: gap, currency, lines, lines_total: total } = result
  const sum = moneyText(Math.abs(gap ?? 0), currency, i18n.language)
  const text = gap
    ? gap > 0
      ? total > 0
        ? s('partly.missingLines', { sum })
        : s('partly.missing', { sum })
      : total > 0
        ? s('partly.moreLines', { sum })
        : s('partly.more', { sum })
    : s('partly.lines')
  const shown = all ? lines : lines.slice(0, FIRST)
  const canFix = result.request !== null
  return (
    <>
      <Summary
        art={<StatementArt problem />}
        title={s('partly.title')}
        caption={aboutText(result, i18n.language)}
        text={text}
      />
      {shown.length > 0 ? (
        <ul className="mx-4 grid w-auto gap-2 md:mx-0 md:w-120 md:max-w-full md:justify-self-center">
          {shown.map(({ text: line, problem }, index) => (
            <li
              key={index}
              className="rounded-md bg-card px-3.5 py-3 text-[0.9375rem]/5.25 wrap-anywhere"
            >
              {line}
              <small className="block text-sm/5 text-muted-foreground">
                {s(REASONS[problem])}
              </small>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mx-auto grid w-full max-w-80 gap-2 px-4 md:px-0">
        {total > shown.length ? (
          all ? (
            <p className="text-center text-sm text-muted-foreground">
              {s('partly.rest', { count: total - shown.length })}
            </p>
          ) : (
            <Button variant="ghost" onClick={() => setAll(true)}>
              {s('partly.rest', { count: total - shown.length })}
            </Button>
          )
        ) : null}
        {error ? (
          <p role="alert" className="text-center text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        {canFix ? (
          <Button disabled={pending} onClick={onFix}>
            {s('fix.open')}
          </Button>
        ) : null}
        {other}
        <Button
          variant={canFix ? 'secondary' : 'default'}
          disabled={!online}
          pending={pending}
          onClick={onAdd}
        >
          {s('partly.asIs')}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={onLeave}>
          {s('partly.leave')}
        </Button>
      </div>
    </>
  )
}
