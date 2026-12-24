import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LabelColor, TitleStatus } from '@/api/generated'
import { ChoiceChip } from '@/components/Choices'
import { Badge } from '@/components/ui/badge'
import { LABEL_CLASSES, scoreStyle } from '@/watchlist/entries/colors'
import { STATUS_ICONS } from '@/watchlist/voice'
import '@/watchlist/watchlist.css'
import { TONES } from '../tones'
import { Block, Page, PageHeader, Specimen } from '../parts'

const GENRES = ['drama', 'comedy', 'scienceFiction', 'animation'] as const
const RATINGS = Array.from({ length: 10 }, (_, i) => i + 1)

export function ChipsPage() {
  const { t } = useTranslation('showcase')
  const { t: tList } = useTranslation('watchlist')
  const [genre, setGenre] = useState<(typeof GENRES)[number]>('comedy')
  return (
    <Page>
      <PageHeader title={t('chips.title')} intro={t('chips.intro')} />

      <Block title={t('chips.badges.title')} note={t('chips.badges.note')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {TONES.map(({ key, section }) => (
            <Specimen
              key={key}
              label={t(`tones.${key}`)}
              data-section={section}
            >
              <div className="flex flex-wrap gap-2">
                <Badge>{t('chips.badge')}</Badge>
                <Badge variant="secondary">{t('chips.softBadge')}</Badge>
                <Badge variant="secondary">{t('chips.outlineBadge')}</Badge>
              </div>
            </Specimen>
          ))}
        </div>
      </Block>

      <Block title={t('chips.statuses.title')} note={t('chips.statuses.note')}>
        <Specimen data-section="watchlist">
          <div className="title-status max-w-md">
            {Object.values(TitleStatus).map((status) => {
              const Icon = STATUS_ICONS[status]
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={status === 'now'}
                >
                  <Icon aria-hidden="true" className="size-5.5" />
                  {tList(`status.shared.${status}`)}
                </button>
              )
            })}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.genres.title')} note={t('chips.genres.note')}>
        <Specimen data-section="watchlist">
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((name) => (
              <ChoiceChip
                key={name}
                selected={name === genre}
                onSelect={() => setGenre(name)}
              >
                {t(`demo.genres.${name}`)}
              </ChoiceChip>
            ))}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.labels.title')} note={t('chips.labels.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(LabelColor).map((color) => (
              <span
                key={color}
                className={`rounded-md px-3 py-2 text-sm/5 font-semibold ${LABEL_CLASSES[color]}`}
              >
                {tList(`labels.colors.${color}`)}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.ratings.title')} note={t('chips.ratings.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {RATINGS.map((n) => (
              <span key={n} style={scoreStyle(n)} className="rating-mark">
                {n}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>
    </Page>
  )
}
