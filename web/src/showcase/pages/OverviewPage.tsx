import { useTranslation } from 'react-i18next'
import { Block, Page, PageHeader } from '../parts'

const PRINCIPLES = ['usability', 'motion', 'light', 'tone'] as const

export function OverviewPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('overview.title')} intro={t('overview.intro')} />
      <Block title={t('overview.principles.title')}>
        <ul className="grid max-w-4xl gap-3 sm:grid-cols-2">
          {PRINCIPLES.map((key) => (
            <li
              key={key}
              className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4"
            >
              <p className="font-medium">
                {t(`overview.principles.${key}.title`)}
              </p>
              <p className="text-sm text-muted-foreground">
                {t(`overview.principles.${key}.text`)}
              </p>
            </li>
          ))}
        </ul>
      </Block>
      <Block
        title={t('overview.source.title')}
        note={t('overview.source.text')}
      >
        <ol className="flex max-w-2xl flex-col gap-2 text-sm">
          {(['tokens', 'web', 'compose', 'checks'] as const).map((key, i) => (
            <li key={key} className="flex gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-sm bg-primary-container text-xs font-semibold text-on-primary-container">
                {i + 1}
              </span>
              <span>{t(`overview.source.${key}`)}</span>
            </li>
          ))}
        </ol>
      </Block>
      <Block
        title={t('overview.reading.title')}
        note={t('overview.reading.text')}
      />
    </Page>
  )
}
