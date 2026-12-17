import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { TONES } from '../tones'
import { Block, Page, PageHeader, Specimen } from '../parts'

export function SectionsPage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('sections.title')} intro={t('sections.intro')} />
      <Block title={t('sections.tones.title')} note={t('sections.tones.note')}>
        <div className="grid gap-3 lg:grid-cols-2">
          {TONES.map(({ key, section }) => (
            <Specimen key={key} data-section={section}>
              <div className="flex items-center gap-3">
                <span className="size-8 shrink-0 rounded-md bg-tone" />
                <div className="flex flex-col">
                  <p className="font-heading font-bold">{t(`tones.${key}`)}</p>
                  <p className="text-sm text-muted-foreground">
                    {t(`sections.uses.${key}`)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button>{t('buttons.main')}</Button>
                <Button variant="secondary">{t('buttons.soft')}</Button>
                <Badge variant="secondary">{t('chips.softBadge')}</Badge>
                <Checkbox defaultChecked aria-label={t('chips.badge')} />
                <Switch defaultChecked aria-label={t('chips.badge')} />
              </div>
            </Specimen>
          ))}
        </div>
      </Block>
      <Block
        title={t('sections.blocks.title')}
        note={t('sections.blocks.note')}
      />
    </Page>
  )
}
