import { useTranslation } from 'react-i18next'
import rawTokens from '../../../../design/tokens.json'
import { COLOR_ROLES, kebab, parseTokens } from '@/design/tokens'
import { useDark, useSettings } from '../settings'
import { TONES } from '../tones'
import { Block, Page, PageHeader } from '../parts'

const tokens = parseTokens(rawTokens)

/** A colour sample with its CSS variable and its value in the current theme. */
function Swatch({
  variable,
  value,
  text,
}: {
  variable: string
  value: string
  text?: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-md border border-border text-xs font-semibold"
        style={{
          background: `var(--${variable})`,
          color: text ? `var(--${text})` : undefined,
        }}
      >
        {text ? 'Aa' : null}
      </span>
      <span className="flex min-w-0 flex-col">
        <code className="truncate text-xs">--{variable}</code>
        <span className="text-xs text-muted-foreground tabular-nums">
          {value}
        </span>
      </span>
    </div>
  )
}

const GRID = 'grid gap-3 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]'

export function ColorsPage() {
  const { t } = useTranslation('showcase')
  const dark = useDark(useSettings().theme)
  const theme = tokens.themes[dark ? 'dark' : 'light']
  return (
    <Page>
      <PageHeader title={t('colors.title')} intro={t('colors.intro')} />

      <Block title={t('colors.roles.title')} note={t('colors.roles.note')}>
        <div className={GRID}>
          {COLOR_ROLES.map((role) => (
            <Swatch
              key={role}
              variable={kebab(role)}
              value={theme.color[role]}
            />
          ))}
        </div>
      </Block>

      <Block
        title={t('colors.sections.title')}
        note={t('colors.sections.note')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {TONES.map(({ key, section }) => {
            const name = section ?? 'primary'
            const set = section
              ? theme.section[section]
              : {
                  color: theme.color.primary,
                  onColor: theme.color.onPrimary,
                  container: theme.color.primaryContainer,
                  onContainer: theme.color.onPrimaryContainer,
                }
            return (
              <div
                key={key}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
              >
                <p className="font-medium">{t(`tones.${key}`)}</p>
                <Swatch
                  variable={name}
                  value={`${set.color} / ${set.onColor}`}
                  text={`on-${name}`}
                />
                <Swatch
                  variable={`${name}-container`}
                  value={`${set.container} / ${set.onContainer}`}
                  text={`on-${name}-container`}
                />
              </div>
            )
          })}
        </div>
      </Block>

      <Block title={t('colors.ratings.title')} note={t('colors.ratings.note')}>
        {(['strong', 'soft'] as const).map((kind) => (
          <div key={kind} className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">
              {t(`colors.ratings.${kind}`)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {theme.rating.map((_, i) => {
                const n = i + 1
                const fill =
                  kind === 'strong' ? `rating-${n}` : `rating-${n}-container`
                return (
                  <span
                    key={n}
                    className="grid size-9 place-items-center rounded-sm text-sm font-semibold tabular-nums"
                    style={{
                      background: `var(--${fill})`,
                      color: `var(--on-${fill})`,
                    }}
                  >
                    {n}
                  </span>
                )
              })}
            </div>
          </div>
        ))}
      </Block>

      <Block title={t('colors.labels.title')} note={t('colors.labels.note')}>
        <div className={GRID}>
          {Object.entries(theme.label).map(([name, tone]) => (
            <Swatch
              key={name}
              variable={`label-${kebab(name)}-container`}
              value={`${tone.container} / ${tone.onContainer}`}
              text={`on-label-${kebab(name)}-container`}
            />
          ))}
        </div>
      </Block>
    </Page>
  )
}
