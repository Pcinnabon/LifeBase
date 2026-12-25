import { Bell, BookOpenCheck, FileText, Shapes } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Block, RowLink } from '@/components/Block'
import { openedFrom } from '@/layout/goBack'
import { CATEGORIES, OVERVIEW, REMINDERS, RULES, UPLOAD } from './addresses'
import { InnerPage } from './SectionPage'

/** Everything the section can be adjusted with. */
export function SettingsPage() {
  const { t } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  return (
    <InnerPage title={t('settings.title')} back={OVERVIEW}>
      <Block rows>
        <RowLink
          to={CATEGORIES}
          state={state}
          icon={Shapes}
          title={t('categories.title')}
          detail={t('categories.text')}
        />
        <RowLink
          to={RULES}
          state={state}
          icon={BookOpenCheck}
          title={t('rules.title')}
          detail={t('rules.text')}
        />
        <RowLink
          to={REMINDERS}
          state={state}
          icon={Bell}
          title={t('reminders.title')}
          detail={t('reminders.text')}
        />
        <RowLink
          to={UPLOAD}
          state={state}
          icon={FileText}
          title={t('settings.statements')}
          detail={t('settings.statementsText')}
        />
      </Block>
    </InnerPage>
  )
}
