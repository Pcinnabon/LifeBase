import { useTranslation } from 'react-i18next'
import rawTokens from '../../../../design/tokens.json'
import { parseTokens } from '@/design/tokens'
import { Block, Page, PageHeader } from '../parts'

const { radius } = parseTokens(rawTokens)

const SHAPES = [
  { key: 'element', px: radius.element, className: 'h-10 w-28' },
  { key: 'row', px: radius.row, className: 'h-12 w-full max-w-72' },
  { key: 'card', px: radius.card, className: 'h-28 w-full max-w-72' },
] as const

export function ShapePage() {
  const { t } = useTranslation('showcase')
  return (
    <Page>
      <PageHeader title={t('shape.title')} intro={t('shape.intro')} />
      <Block title={t('shape.radii')}>
        <div className="grid gap-3 sm:grid-cols-3">
          {SHAPES.map(({ key, px, className }) => (
            <div
              key={key}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div
                className={`border-2 border-on-primary-container bg-primary-container ${className}`}
                style={{ borderRadius: px }}
              />
              <p className="font-medium">
                {t(`shape.${key}.title`)} · {px} px
              </p>
              <p className="text-sm text-muted-foreground">
                {t(`shape.${key}.text`)}
              </p>
            </div>
          ))}
        </div>
      </Block>
    </Page>
  )
}
