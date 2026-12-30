import { Bot, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Block, RowLink } from '@/components/Block'
import { openedFrom } from '@/layout/goBack'
import { FRIENDS } from '@/profile/useFriends'
import { SectionReminders } from '@/reminders/ReminderSettings'
import { ASSISTANT, HOME } from './addresses'
import { InnerPage } from './SectionPage'

/** What Today reminds of, whom errands can be given to, and a way to bring many in. */
export function SettingsPage() {
  const { t } = useTranslation('personal')
  const state = openedFrom(useLocation())
  return (
    <InnerPage title={t('settings.title')} back={HOME}>
      <Block rows>
        <RowLink
          plain
          icon={Bot}
          to={ASSISTANT}
          state={state}
          title={t('assistant.open')}
        />
        <RowLink
          plain
          icon={Users}
          to={FRIENDS}
          state={state}
          title={t('friends.title')}
          detail={t('settings.friends')}
        />
      </Block>
      <SectionReminders
        section="personal"
        texts={{ date: t('remind.date'), event: t('remind.event') }}
      />
    </InnerPage>
  )
}
