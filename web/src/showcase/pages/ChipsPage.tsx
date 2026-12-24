import { useTranslation } from 'react-i18next'
import { LabelColor } from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import {
  GENRE_CLASSES,
  LABEL_CLASSES,
  STATUS_CLASSES,
  ratingClasses,
} from '@/watchlist/entries/colors'
import { TONES } from '../tones'
import { Block, Page, PageHeader, Specimen } from '../parts'

const CHIP = 'rounded-sm px-1.5 py-0.5 text-xs font-medium'
const STATUSES = ['want', 'now', 'pause', 'done'] as const
const GENRES = ['drama', 'comedy', 'scienceFiction', 'animation'] as const
const RATINGS = Array.from({ length: 10 }, (_, i) => i + 1)

export function ChipsPage() {
  const { t } = useTranslation('showcase')
  const { t: tApp } = useTranslation()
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
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map((status) => (
              <span
                key={status}
                className={`${CHIP} ${STATUS_CLASSES[status]}`}
              >
                {tApp(`entries.status.${status}`)}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.genres.title')} note={t('chips.genres.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((genre) => (
              <span key={genre} className={`${CHIP} ${GENRE_CLASSES}`}>
                {t(`demo.genres.${genre}`)}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.labels.title')} note={t('chips.labels.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(LabelColor).map((color) => (
              <span key={color} className={`${CHIP} ${LABEL_CLASSES[color]}`}>
                # {tApp(`entries.labels.colors.${color}`)}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>

      <Block title={t('chips.ratings.title')} note={t('chips.ratings.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-1.5">
            {RATINGS.map((n) => (
              <span
                key={n}
                className={`grid size-8 place-items-center rounded-sm text-sm font-semibold tabular-nums ${ratingClasses(n)}`}
              >
                {n}
              </span>
            ))}
          </div>
        </Specimen>
      </Block>
    </Page>
  )
}
