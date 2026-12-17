import { PlusIcon, SearchIcon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { TONES } from '../tones'
import { Block, Page, PageHeader, Specimen } from '../parts'

const SIZES = ['xs', 'sm', 'default', 'lg'] as const

export function ButtonsPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('buttons.title')} intro={t('buttons.intro')} />

      <Block
        title={t('buttons.variants.title')}
        note={t('buttons.variants.note')}
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {TONES.map(({ key, section }) => (
            <Specimen
              key={key}
              label={t(`tones.${key}`)}
              data-section={section}
            >
              <div className="flex flex-wrap gap-2">
                <Button>{t('buttons.main')}</Button>
                <Button variant="secondary">{t('buttons.soft')}</Button>
                <Button variant="outline">{t('buttons.outline')}</Button>
                <Button variant="ghost">{t('buttons.ghost')}</Button>
                <Button variant="link">{t('buttons.link')}</Button>
              </div>
            </Specimen>
          ))}
        </div>
      </Block>

      <Block title={t('buttons.states.title')} note={t('buttons.states.note')}>
        <Specimen>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive">
              <Trash2Icon />
              {t('buttons.delete')}
            </Button>
            <Button disabled>{t('buttons.disabled')}</Button>
            <Button variant="secondary" disabled>
              {t('buttons.disabled')}
            </Button>
          </div>
        </Specimen>
      </Block>

      <Block title={t('buttons.sizes.title')} note={t('buttons.sizes.note')}>
        <Specimen>
          <div className="flex flex-wrap items-center gap-2">
            {SIZES.map((size) => (
              <Button key={size} size={size} variant="secondary">
                <PlusIcon />
                {t('buttons.add')}
              </Button>
            ))}
            <Button
              size="icon"
              variant="secondary"
              aria-label={t('buttons.add')}
            >
              <PlusIcon />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('buttons.search')}
            >
              <SearchIcon />
            </Button>
          </div>
        </Specimen>
      </Block>
    </Page>
  )
}
