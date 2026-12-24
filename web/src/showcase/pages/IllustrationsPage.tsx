import { useTranslation } from 'react-i18next'
import { Door } from '@/auth/WelcomeDoor'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { DoneArt } from '@/illustrations/DoneArt'
import { MovieNightArt } from '@/illustrations/MovieNightArt'
import { OfflineArt } from '@/illustrations/OfflineArt'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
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
      <Block
        title={t('illustrations.pages.title')}
        note={t('illustrations.pages.note')}
      >
        <Replayable>
          {(round) => (
            <div key={round} className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['welcome', Door],
                  ['done', DoneArt],
                  ['choose', ChooseArt],
                  ['lists', MovieNightArt],
                  ['offline', OfflineArt],
                  ['failed', UnavailableArt],
                ] as const
              ).map(([key, Art]) => (
                <Specimen
                  key={key}
                  label={t(`illustrations.pages.${key}`)}
                  className="items-center"
                >
                  <div className="w-full max-w-66">
                    <Art />
                  </div>
                </Specimen>
              ))}
            </div>
          )}
        </Replayable>
      </Block>
    </Page>
  )
}
