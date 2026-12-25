import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ExpenseImportResponse } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { OVERVIEW, QUESTIONS } from './addresses'
import { accountText, periodText } from './statementText'

/** What came of an upload. */
export function UploadResult({ result }: { result: ExpenseImportResponse }) {
  const { t, i18n } = useTranslation('expenses')
  return (
    <Block role="status" title={t('upload.ready')}>
      {result.statements.map((statement) => (
        <div key={statement.id} className="grid gap-1">
          <p className="font-medium">
            {accountText(statement)}
            <small className="block text-sm/5 font-normal text-muted-foreground">
              {periodText(statement, i18n.language)}
            </small>
          </p>
          <p>
            {[
              t('upload.added', { count: statement.added }),
              statement.repeated > 0
                ? t('upload.repeated', { count: statement.repeated })
                : null,
            ]
              .filter(Boolean)
              .join('. ')}
          </p>
          {statement.unread > 0 || statement.totals_match === false ? (
            <p className="text-destructive">
              {statement.unread > 0
                ? t('upload.unread', { count: statement.unread })
                : t('upload.mismatch')}
            </p>
          ) : statement.totals_match ? (
            <p className="text-sm/5 text-muted-foreground">
              {t('upload.match')}
            </p>
          ) : null}
        </div>
      ))}
      <div className="grid gap-3 md:flex">
        {result.to_review > 0 ? (
          <Button asChild>
            <Link to={QUESTIONS}>{t('questions.answer')}</Link>
          </Button>
        ) : null}
        <Button
          asChild
          variant={result.to_review > 0 ? 'secondary' : 'default'}
        >
          <Link to={OVERVIEW}>{t('questions.toOverview')}</Link>
        </Button>
      </div>
    </Block>
  )
}
