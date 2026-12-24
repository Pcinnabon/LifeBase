import { useTranslation } from 'react-i18next'
import { useSaveProfile } from '@/auth/session'
import { Block } from '@/components/Block'
import { useTheme } from '@/theme/useTheme'
import { LanguageChoices, ThemeChoices } from './Appearance'
import type { PanelProps } from './panel'
import { TimeZoneBlock } from './TimeZoneBlock'

/** The language, the theme and the time zone. Each is saved at once; what the server did
 * not take goes back. */
export function InterfacePanel({ heading }: PanelProps) {
  const { t, i18n } = useTranslation()
  const { mode, setMode } = useTheme()
  const save = useSaveProfile()
  return (
    <>
      <Block heading={heading} title={t('language.label')}>
        <LanguageChoices
          disabled={save.isPending}
          onChange={(locale) => {
            const before = i18n.language
            void i18n.changeLanguage(locale)
            save.mutate(
              { data: { locale } },
              { onError: () => void i18n.changeLanguage(before) },
            )
          }}
        />
      </Block>
      <Block title={t('theme.label')}>
        <ThemeChoices
          disabled={save.isPending}
          onChange={(theme) => {
            setMode(theme)
            save.mutate({ data: { theme } }, { onError: () => setMode(mode) })
          }}
        />
      </Block>
      <TimeZoneBlock save={save} />
    </>
  )
}
