import { Monitor, Moon, Sun } from 'lucide-react'
import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Choices } from '@/components/Choices'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TickIcon } from '@/components/TickIcon'
import { RatingPicker } from '@/watchlist/entries/RatingPicker'
import { THEME_MODES, type ThemeMode } from '@/theme/theme'
import { Block, Page, PageHeader, Specimen } from '../parts'

const VERSIONS = ['short', 'full'] as const
const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon }
const TABS = ['today', 'programs', 'calendar', 'stats'] as const

/** A workout set: its number gives way to a drawn tick once it is done. */
function SetTile({ n, done: initial = false }: { n: number; done?: boolean }) {
  const { t } = useTranslation('showcase')
  const [done, setDone] = React.useState(initial)
  return (
    <button
      type="button"
      data-slot="button"
      data-done={done}
      onClick={() => setDone(!done)}
      aria-pressed={done}
      aria-label={t('selection.sets.set', { n })}
      className="group/set grid size-12 place-items-center rounded-md border border-input text-base font-medium tabular-nums transition-[color,background-color,border-color,scale] duration-(--duration-press) ease-standard active:scale-[0.95] data-[done=true]:border-tone data-[done=true]:bg-tone data-[done=true]:text-on-tone"
    >
      <span className="col-start-1 row-start-1 transition-[opacity,scale] duration-(--duration-fast) ease-standard group-data-[done=true]/set:scale-50 group-data-[done=true]/set:opacity-0">
        {n}
      </span>
      <TickIcon drawn={done} className="col-start-1 row-start-1 size-6" />
    </button>
  )
}

export function SelectionPage() {
  const { t } = useTranslation('showcase')
  const id = React.useId()
  const [tab, setTab] = React.useState<string>('today')
  const [rating, setRating] = React.useState<number | null>(7)
  const [version, setVersion] = React.useState<(typeof VERSIONS)[number]>()
  const [theme, setTheme] = React.useState<ThemeMode>('light')
  return (
    <Page>
      <PageHeader title={t('selection.title')} intro={t('selection.intro')} />
      <div className="grid gap-x-3 gap-y-10 lg:grid-cols-2">
        <Block
          title={t('selection.checkbox.title')}
          note={t('selection.checkbox.note')}
        >
          <Specimen data-section="workouts">
            {(['warmup', 'stretch'] as const).map((item, i) => (
              <div key={item} className="flex items-center gap-2.5">
                <Checkbox id={`${id}-${item}`} defaultChecked={i === 0} />
                <Label htmlFor={`${id}-${item}`}>
                  {t(`selection.checkbox.${item}`)}
                </Label>
              </div>
            ))}
          </Specimen>
        </Block>

        <Block
          title={t('selection.switch.title')}
          note={t('selection.switch.note')}
        >
          <Specimen>
            {(['sound', 'vibration'] as const).map((item, i) => (
              <div
                key={item}
                className="flex items-center justify-between gap-3"
              >
                <Label htmlFor={`${id}-${item}`}>
                  {t(`selection.switch.${item}`)}
                </Label>
                <Switch id={`${id}-${item}`} defaultChecked={i === 1} />
              </div>
            ))}
          </Specimen>
        </Block>

        <Block
          title={t('selection.choices.title')}
          note={t('selection.choices.note')}
          className="lg:col-span-2"
        >
          <Specimen>
            <Choices
              label={t('selection.choices.version')}
              options={VERSIONS.map((option) => ({
                value: option,
                label: t(`selection.choices.${option}`),
              }))}
              value={version}
              onChange={setVersion}
            />
            <Choices
              label={t('controls.theme')}
              options={THEME_MODES.map((option) => ({
                value: option,
                label: t(`controls.themes.${option}`),
                icon: THEME_ICONS[option],
              }))}
              value={theme}
              onChange={setTheme}
            />
          </Specimen>
        </Block>

        <Block
          title={t('selection.tabs.title')}
          note={t('selection.tabs.note')}
          className="lg:col-span-2"
        >
          <Specimen data-section="workouts">
            {(['default', 'line'] as const).map((variant) => (
              <Tabs key={variant} value={tab} onValueChange={setTab}>
                <TabsList variant={variant} className="w-full">
                  {TABS.map((key) => (
                    <TabsTrigger key={key} value={key}>
                      {t(`selection.tabs.${key}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            ))}
          </Specimen>
        </Block>

        <Block
          title={t('selection.sets.title')}
          note={t('selection.sets.note')}
        >
          <Specimen data-section="workouts">
            <div className="flex flex-wrap gap-2">
              <SetTile n={1} done />
              <SetTile n={2} done />
              <SetTile n={3} />
              <SetTile n={4} />
            </div>
          </Specimen>
        </Block>

        <Block
          title={t('selection.rating.title')}
          note={t('selection.rating.note')}
        >
          <Specimen data-section="watchlist">
            <RatingPicker
              value={rating}
              onChange={setRating}
              label={t('selection.rating.label')}
            />
          </Specimen>
        </Block>
      </div>
    </Page>
  )
}
