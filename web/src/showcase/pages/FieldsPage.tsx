import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { SearchField } from '@/components/SearchField'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { Block, Page, PageHeader, Specimen } from '../parts'

const KINDS = ['movie', 'series', 'anime'] as const

export function FieldsPage() {
  const { t } = useTranslation('showcase')
  const { t: tApp } = useTranslation()
  const { t: tList } = useTranslation('watchlist')
  const [search, setSearch] = React.useState('')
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
            <Field label={t('fields.name')} defaultValue={t('demo.name')} />
            <Field
              label={t('fields.nickname')}
              prefix="@"
              defaultValue={t('demo.name').toLowerCase()}
              hint={t('fields.nicknameHint')}
            />
            <Field
              label={t('fields.email')}
              defaultValue="alex@example.test"
              disabled
            />
            <SearchField
              label={t('fields.search')}
              value={search}
              onChange={setSearch}
            />
          </Specimen>
        </Block>
        <Block title={t('fields.other.title')} note={t('fields.other.note')}>
          <Specimen>
            <NativeSelect aria-label={tList('edit.kind')} defaultValue="movie">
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
            <Field
              label={t('fields.weight')}
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              error={invalid ? t('fields.weightError') : undefined}
            />
          </Specimen>
        </Block>
      </div>
    </Page>
  )
}
