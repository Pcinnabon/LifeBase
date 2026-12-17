import { useTranslation } from 'react-i18next'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { Block, Page, PageHeader, Replayable, Specimen } from '../parts'

export function IllustrationsPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader
        title={t('illustrations.title')}
        intro={t('illustrations.intro')}
      />
      <Block
        title={t('illustrations.popcorn.title')}
        note={t('illustrations.popcorn.note')}
      >
        <Specimen className="max-w-md" data-section="watchlist">
          <Replayable>
            {(round) => (
              <PopcornIllustration key={round} className="h-48 w-full" />
            )}
          </Replayable>
        </Specimen>
      </Block>
    </Page>
  )
}
