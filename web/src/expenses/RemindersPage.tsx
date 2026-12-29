import { useTranslation } from 'react-i18next'
import { SectionReminders } from '@/reminders/ReminderSettings'
import { SETTINGS } from './addresses'
import { InnerPage } from './SectionPage'

/** What Today reminds of here, how often, and whether at all: the same as in the profile. */
export function RemindersPage() {
  const { t } = useTranslation('expenses')
  return (
    <InnerPage title={t('reminders.title')} back={SETTINGS}>
      <SectionReminders
        section="expenses"
        texts={{
          calendar: t('reminders.calendar'),
          event: t('reminders.event'),
        }}
      />
    </InnerPage>
  )
}
