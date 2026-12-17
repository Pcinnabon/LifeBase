import { useTranslation } from 'react-i18next'
import { Block, Page, PageHeader, Specimen } from '../parts'

/** The text styles the screens use, as Tailwind classes. */
const HEADINGS = [
  { key: 'page', className: 'font-heading text-2xl font-bold' },
  { key: 'section', className: 'font-heading text-lg font-bold' },
  { key: 'card', className: 'font-heading text-base font-bold' },
] as const

const TEXTS = [
  { key: 'body', className: 'text-base' },
  { key: 'secondary', className: 'text-sm text-muted-foreground' },
  { key: 'small', className: 'text-xs text-muted-foreground' },
  { key: 'numbers', className: 'text-base font-semibold tabular-nums' },
] as const

export function TypographyPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('typography.title')} intro={t('typography.intro')} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Specimen label="Unbounded · 700">
          <p className="font-heading text-4xl font-bold">
            {t('typography.glyphs')}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('typography.heading')}
          </p>
        </Specimen>
        <Specimen label="Golos Text · 400–600">
          <p className="text-4xl">{t('typography.glyphs')}</p>
          <p className="text-sm text-muted-foreground">
            {t('typography.body')}
          </p>
        </Specimen>
      </div>
      <Block title={t('typography.styles')}>
        <div className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
          {[...HEADINGS, ...TEXTS].map(({ key, className }) => (
            <div
              key={key}
              className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr] sm:items-baseline"
            >
              <p className="text-xs text-muted-foreground">
                {t(`typography.samples.${key}.label`)}
              </p>
              <p className={className}>{t(`typography.samples.${key}.text`)}</p>
            </div>
          ))}
        </div>
      </Block>
      <Block
        title={t('typography.alphabets.title')}
        note={t('typography.alphabets.note')}
      >
        <Specimen>
          <p className="font-heading text-lg font-bold">
            {t('typography.alphabets.sample')}
          </p>
          <p>{t('typography.alphabets.sample')} 0123456789</p>
        </Specimen>
      </Block>
    </Page>
  )
}
