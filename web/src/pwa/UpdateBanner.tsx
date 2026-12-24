import { useTranslation } from 'react-i18next'
import { Banner } from '@/components/Banner'
import { declineUpdate, useUpdateOffer } from './updateOffer'

/** Offers a downloaded new version of the website on Today (AppUpdate finds it). */
export function UpdateBanner() {
  const { t } = useTranslation()
  const apply = useUpdateOffer()
  if (!apply) return null
  return (
    <Banner
      action={{ label: t('pwa.reload'), onSelect: apply }}
      onClose={declineUpdate}
    >
      {t('pwa.updateText')}
    </Banner>
  )
}
