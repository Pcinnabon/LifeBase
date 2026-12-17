import * as React from 'react'
import { SearchIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Block, Page, PageHeader, Specimen } from '../parts'

const KINDS = ['movie', 'series', 'anime'] as const

export function FieldsPage() {
  const { t } = useTranslation('showcase')
  const { t: tApp } = useTranslation()
  const id = React.useId()
  // Red only once something wrong was typed, never before.
  const [weight, setWeight] = React.useState('0')
  const invalid =
    weight.trim() !== '' && !(Number(weight.replace(',', '.')) > 0)
  return (
    <Page>
      <PageHeader title={t('fields.title')} intro={t('fields.intro')} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Block title={t('fields.text.title')} note={t('fields.text.note')}>
          <Specimen>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-name`}>{t('fields.name')}</Label>
              <Input id={`${id}-name`} defaultValue={t('demo.name')} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-empty`}>{t('fields.watchlist')}</Label>
              <Input id={`${id}-empty`} placeholder={t('demo.watchlist')} />
            </div>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={t('fields.search')}
                placeholder={t('fields.search')}
                className="pl-8"
              />
            </div>
          </Specimen>
        </Block>
        <Block title={t('fields.other.title')} note={t('fields.other.note')}>
          <Specimen>
            <NativeSelect
              aria-label={tApp('entries.sheet.kind')}
              defaultValue="movie"
            >
              {KINDS.map((kind) => (
                <NativeSelectOption key={kind} value={kind}>
                  {tApp(`entries.kind.${kind}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Textarea
              aria-label={t('fields.note')}
              placeholder={t('fields.note')}
            />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-weight`}>{t('fields.weight')}</Label>
              <Input
                id={`${id}-weight`}
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-weight-error` : undefined}
              />
              {invalid && (
                <p
                  id={`${id}-weight-error`}
                  className="text-xs text-destructive"
                >
                  {t('fields.weightError')}
                </p>
              )}
            </div>
          </Specimen>
        </Block>
      </div>
    </Page>
  )
}
