import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { Banner } from '@/components/Banner'
import { errorMessage } from '@/i18n/errors'
import { dayAddress } from './addresses'
import { dateText } from './format'
import { dismissRejection, useOutbox } from './outbox'

/** Workout changes made without a network that the server refused: a banner on Today and in
 * Workouts for each of them, with the reason, until the member closes it. */
export function RefusedChanges() {
  const { t, i18n } = useTranslation()
  const { rejected } = useOutbox()
  return rejected.map((item) => (
    <Banner
      key={item.id}
      action={{
        label: t('workouts.outbox.check'),
        to: dayAddress(item.day),
      }}
      onClose={() => void dismissRejection(item.id)}
    >
      {t('workouts.outbox.refused', {
        date: dateText(item.day, i18n.language),
        reason: errorMessage(t, new ApiError(409, item.code)),
      })}
    </Banner>
  ))
}
